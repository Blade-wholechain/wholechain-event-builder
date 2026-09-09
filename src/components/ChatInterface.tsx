"use client";

import { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { Loader2, Send, Trash2 } from "lucide-react";
import type {
  ApiTurnDebug,
  AppConfig,
  ChatAttachment,
  ChatMessage,
  ConfirmationProposal,
  IntegrationCallDebug,
  WorkflowContext,
  WorkflowDocumentAssignment,
  WorkflowRun,
  WorkflowStageUpload,
} from "@/lib/types";
import { WORKFLOW_STAGE_AUTO } from "@/lib/types";
import { buildWorkflowMessagePrefix } from "@/lib/resolve-workflow-defaults";
import { buildWorkflowDocumentAssignmentNote } from "@/lib/workflow-documents";
import {
  formatBulkSubmitMessage,
  getProposalKind,
  getProposalOrder,
  proposalKey,
} from "@/lib/confirmation-blocks";
import { gateFalseWriteSuccessContent } from "@/lib/submit-truth-gate";
import { DocumentUpload } from "./DocumentUpload";
import { WorkflowDocumentUpload } from "./workflows/WorkflowDocumentUpload";
import { MessageBubble } from "./MessageBubble";
import { VoiceInputButton } from "./VoiceInputButton";
import { useSpeechToText } from "@/hooks/useSpeechToText";

interface ChatInterfaceProps {
  config: AppConfig;
  modelLabel: string;
  workflowRun?: WorkflowRun;
  workflowContext?: WorkflowContext;
  welcomeMessage?: string;
  onWorkflowRunMessagesChange?: (messages: ChatMessage[]) => void;
  onDocumentUploaded?: (
    fileName: string,
    docId: string,
    assignment: WorkflowDocumentAssignment
  ) => void;
  onWorkflowEventSubmitted?: () => void;
}

const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content: `Welcome! I'm your **Wholechain Event Builder**.

Upload a business document (invoice, packing slip, BOL, production record, etc.) and I'll:

1. Analyze the document and determine the event type (receive, ship, commission, transform, aggregation, disaggregation, decommission)
2. Look up your Wholechain **products** and **locations**
3. Propose matches with confidence scores (fuzzy matching — exact names not required)
4. Ask you to confirm the field values before anything is sent
5. Submit or delete events only when you explicitly approve

Try uploading a document to get started, or describe the event you need to build.`,
  timestamp: Date.now(),
};

const QUICK_PROMPTS = [
  "I uploaded a document — please analyze it and determine the event type.",
  "Look up Wholechain events for this PO and lot number.",
  "Confirmed — proceed with those values.",
  "Submit the event to Wholechain.",
];

const WORKFLOW_QUICK_PROMPTS = [
  "I uploaded documents — build proposals for every stage in this workflow.",
  "Submit all confirmed events to Wholechain.",
  "Look up Wholechain events for this PO and lot number.",
];

function buildWelcomeMessage(content: string): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    content,
    timestamp: Date.now(),
  };
}

export function ChatInterface({
  config,
  modelLabel,
  workflowRun,
  workflowContext,
  welcomeMessage,
  onWorkflowRunMessagesChange,
  onDocumentUploaded,
  onWorkflowEventSubmitted,
}: ChatInterfaceProps) {
  const welcome = welcomeMessage
    ? buildWelcomeMessage(welcomeMessage)
    : DEFAULT_WELCOME_MESSAGE;

  const initialMessages =
    workflowRun && workflowRun.messages.length > 0 ? workflowRun.messages : [welcome];

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [workflowUploads, setWorkflowUploads] = useState<WorkflowStageUpload[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toolCallsByMessage, setToolCallsByMessage] = useState<Record<string, string[]>>({});
  const [integrationCallsByMessage, setIntegrationCallsByMessage] = useState<
    Record<string, IntegrationCallDebug[]>
  >({});
  const [blockedWriteByMessage, setBlockedWriteByMessage] = useState<Record<string, boolean>>(
    {}
  );
  const [apiDebugByMessage, setApiDebugByMessage] = useState<Record<string, ApiTurnDebug>>({});
  const [apiDebugPendingId, setApiDebugPendingId] = useState<string | null>(null);
  const [apiDebugErrorByMessage, setApiDebugErrorByMessage] = useState<Record<string, string>>({});
  const [confirmedProposalIds, setConfirmedProposalIds] = useState<Set<string>>(new Set());
  const [submittedProposalIds, setSubmittedProposalIds] = useState<Set<string>>(new Set());
  const [proposalEdits, setProposalEdits] = useState<Record<string, ConfirmationProposal>>({});
  const [focusProposalId, setFocusProposalId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dictationBaseRef = useRef("");

  const appendFinalTranscript = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return dictationBaseRef.current;
    }
    const base = dictationBaseRef.current;
    const needsSpace = base.length > 0 && !/\s$/.test(base);
    dictationBaseRef.current = `${base}${needsSpace ? " " : ""}${trimmed}`;
    return dictationBaseRef.current;
  };

  const speech = useSpeechToText({
    onTranscript: (text, isFinal) => {
      setSpeechError(null);
      if (isFinal) {
        setInput(appendFinalTranscript(text));
        return;
      }

      const interim = text.trim();
      const base = dictationBaseRef.current;
      const needsSpace = base.length > 0 && interim.length > 0 && !/\s$/.test(base);
      setInput(`${base}${needsSpace ? " " : ""}${interim}`);
    },
    onListeningChange: (listening) => {
      if (listening) {
        setSpeechError(null);
      }
    },
    onError: (message) => {
      if (message) {
        setSpeechError(message);
      }
    },
  });

  const handleSpeechToggle = () => {
    if (!speech.isListening) {
      dictationBaseRef.current = textareaRef.current?.value ?? input;
    }
    speech.toggle();
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const syncMessages = (next: ChatMessage[]) => {
    setMessages(next);
    onWorkflowRunMessagesChange?.(next.filter((m) => m.id !== "welcome"));
  };

  const handleConfirmProposal = (
    messageId: string,
    proposal: ConfirmationProposal,
    remaining: ConfirmationProposal[]
  ) => {
    const key = proposalKey(messageId, proposal.id);
    setConfirmedProposalIds((prev) => new Set(prev).add(key));
    setProposalEdits((prev) => ({ ...prev, [key]: proposal }));

    if (remaining[0]) {
      setFocusProposalId(remaining[0].id);
    }
  };

  const handleUnconfirmProposal = (
    messageId: string,
    proposal: ConfirmationProposal,
    allInGroup: ConfirmationProposal[]
  ) => {
    const order = getProposalOrder(proposal);
    const keysToRemove = allInGroup
      .filter((item) => getProposalOrder(item) >= order)
      .map((item) => proposalKey(messageId, item.id));

    setConfirmedProposalIds((prev) => {
      const next = new Set(prev);
      for (const key of keysToRemove) {
        next.delete(key);
      }
      return next;
    });
  };

  const handleSubmitAllProposals = (
    messageId: string,
    proposals: ConfirmationProposal[]
  ) => {
    const keys = proposals.map((proposal) => proposalKey(messageId, proposal.id));
    setSubmittedProposalIds((prev) => {
      const next = new Set(prev);
      for (const key of keys) {
        next.add(key);
      }
      return next;
    });

    void sendMessage(formatBulkSubmitMessage(proposals));

    if (onWorkflowEventSubmitted) {
      const eventCount = proposals.filter((p) => getProposalKind(p) === "event").length;
      for (let i = 0; i < eventCount; i += 1) {
        onWorkflowEventSubmitted();
      }
    }
  };

  const sendMessage = async (
    text: string,
    messageAttachments?: ChatAttachment[],
    uploadsForWorkflow?: WorkflowStageUpload[]
  ) => {
    const trimmed = typeof text === "string" ? text.trim() : "";
    const workflowMode = Boolean(workflowRun);
    const atts =
      messageAttachments ??
      (workflowMode ? (uploadsForWorkflow ?? workflowUploads).map((u) => u.attachment) : attachments);
    const activeUploads = workflowMode ? (uploadsForWorkflow ?? workflowUploads) : [];

    if ((!trimmed && !atts.length) || isLoading) return;

    speech.stop();

    if (!config.anthropicApiKey.trim()) {
      setError("Add your Claude API key in Settings before sending messages.");
      return;
    }

    setError(null);
    setIsLoading(true);

    if (atts.length && onDocumentUploaded) {
      for (const upload of activeUploads.length
        ? activeUploads
        : atts.map((attachment) => ({
            attachment,
            assignedStageId: WORKFLOW_STAGE_AUTO as WorkflowDocumentAssignment,
          }))) {
        onDocumentUploaded(
          upload.attachment.name,
          upload.attachment.id,
          upload.assignedStageId
        );
      }
    }

    const workflowPrefix = workflowContext ? buildWorkflowMessagePrefix(workflowContext) : "";
    const assignmentNote =
      workflowRun && activeUploads.length
        ? buildWorkflowDocumentAssignmentNote(activeUploads, workflowRun.workflowStages)
        : "";
    const messageBody = trimmed || "Please analyze the attached document(s).";
    const userMessage: ChatMessage = {
      id: uuidv4(),
      role: "user",
      content: [workflowPrefix, assignmentNote, messageBody].filter(Boolean).join("\n"),
      attachments: atts.length ? atts : undefined,
      timestamp: Date.now(),
    };

    const nextMessages = [...messages, userMessage];
    syncMessages(nextMessages);
    setInput("");
    setAttachments([]);
    setWorkflowUploads([]);
    setApiDebugPendingId(userMessage.id);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.filter((m) => m.id !== "welcome"),
          config: {
            environment: config.environment,
            apiKey: config.apiKey,
            anthropicApiKey: config.anthropicApiKey,
            claudeModel: config.claudeModel,
            tokenSaverMode: config.tokenSaverMode,
            contextMode: config.contextMode,
          },
          workflowContext,
        }),
      });

      const data = (await response.json()) as {
        content?: string;
        toolCalls?: string[];
        integrationCalls?: IntegrationCallDebug[];
        debug?: ApiTurnDebug;
        blockedFalseSuccess?: boolean;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Request failed (${response.status})`);
      }

      const assistantId = uuidv4();
      const gated = gateFalseWriteSuccessContent({
        content: data.content || "(No response)",
        integrationCalls: data.integrationCalls ?? [],
        toolCalls: data.toolCalls ?? [],
        lastUserText: userMessage.content,
      });
      const assistantContent = gated.content;
      const blockedFalseSuccess = Boolean(
        data.blockedFalseSuccess || gated.blockedFalseSuccess
      );

      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: assistantContent,
        timestamp: Date.now(),
      };

      syncMessages([...nextMessages, assistantMessage]);

      if (data.toolCalls?.length) {
        setToolCallsByMessage((prev) => ({
          ...prev,
          [assistantId]: data.toolCalls!,
        }));

        const submitted =
          !blockedFalseSuccess &&
          (data.integrationCalls ?? []).some(
            (call) =>
              call.ok &&
              (call.path === "Events" || call.path.startsWith("Events/")) &&
              call.method === "POST"
          );
        if (submitted && onWorkflowEventSubmitted) {
          onWorkflowEventSubmitted();
        }
      }

      if (data.integrationCalls?.length) {
        setIntegrationCallsByMessage((prev) => ({
          ...prev,
          [assistantId]: data.integrationCalls!,
        }));
      }

      if (blockedFalseSuccess) {
        setBlockedWriteByMessage((prev) => ({
          ...prev,
          [assistantId]: true,
        }));
      }

      if (data.debug) {
        setApiDebugByMessage((prev) => ({
          ...prev,
          [userMessage.id]: data.debug!,
        }));
      } else {
        setApiDebugErrorByMessage((prev) => ({
          ...prev,
          [userMessage.id]: "No debug payload returned from the server.",
        }));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to send message";
      setError(message);
      setApiDebugErrorByMessage((prev) => ({
        ...prev,
        [userMessage.id]: message,
      }));
    } finally {
      setApiDebugPendingId(null);
      setIsLoading(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input, undefined, workflowUploads);
  };

  const clearChat = () => {
    syncMessages([welcome]);
    setToolCallsByMessage({});
    setIntegrationCallsByMessage({});
    setApiDebugByMessage({});
    setApiDebugPendingId(null);
    setApiDebugErrorByMessage({});
    setBlockedWriteByMessage({});
    setConfirmedProposalIds(new Set());
    setSubmittedProposalIds(new Set());
    setProposalEdits({});
    setFocusProposalId(null);
    setSpeechError(null);
    speech.stop();
    setError(null);
  };

  const quickPrompts = workflowRun ? WORKFLOW_QUICK_PROMPTS : QUICK_PROMPTS;

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] min-h-[500px] bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Environment:{" "}
            <span className="font-medium capitalize text-slate-700 dark:text-slate-200">{config.environment}</span>
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600">|</span>
          <span>
            Model: <span className="font-medium text-slate-700 dark:text-slate-200">{modelLabel}</span>
          </span>
          {workflowRun && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600">|</span>
              <span className="font-medium text-wholechain-600 dark:text-wholechain-400">
                Workflow run
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={clearChat}
          className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            toolCalls={toolCallsByMessage[message.id]}
            integrationCalls={integrationCallsByMessage[message.id]}
            blockedFalseSuccess={blockedWriteByMessage[message.id]}
            apiDebug={apiDebugByMessage[message.id]}
            apiDebugPending={apiDebugPendingId === message.id}
            apiDebugError={apiDebugErrorByMessage[message.id]}
            confirmedProposalIds={confirmedProposalIds}
            submittedProposalIds={submittedProposalIds}
            proposalEdits={proposalEdits}
            focusProposalId={focusProposalId}
            onFocusProposal={setFocusProposalId}
            onConfirmProposal={handleConfirmProposal}
            onUnconfirmProposal={handleUnconfirmProposal}
            onSubmitAllProposals={handleSubmitAllProposals}
          />
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Claude is analyzing and may be calling Wholechain APIs...
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {messages.length <= 1 && (
        <div className="px-4 pb-2 flex flex-wrap gap-2">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-900/50">
        {workflowRun ? (
          <WorkflowDocumentUpload
            uploads={workflowUploads}
            stages={workflowRun.workflowStages}
            onChange={setWorkflowUploads}
          />
        ) : (
          <DocumentUpload attachments={attachments} onChange={setAttachments} />
        )}

        <div className="mt-3 flex gap-2 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (speech.isListening) {
                dictationBaseRef.current = e.target.value;
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input, undefined, workflowUploads);
              }
            }}
            placeholder={
              speech.isListening
                ? "Listening… speak now"
                : workflowRun
                  ? "Add a note with your uploads, or send documents for Wholechain AI to classify..."
                  : "Describe your event, dictate with the mic, or ask Claude to analyze an upload..."
            }
            rows={2}
            disabled={isLoading}
            className={`flex-1 resize-none rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-wholechain-500/30 focus:border-wholechain-500 disabled:opacity-50 bg-white dark:bg-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 ${
              speech.isListening
                ? "border-red-300 dark:border-red-700 ring-2 ring-red-500/20"
                : "border-slate-200 dark:border-slate-700"
            }`}
          />
          <VoiceInputButton
            isListening={speech.isListening}
            isSupported={speech.isSupported}
            disabled={isLoading}
            onToggle={handleSpeechToggle}
          />
          <button
            type="submit"
            disabled={isLoading || (!input.trim() && !(workflowRun ? workflowUploads.length : attachments.length))}
            className="flex-shrink-0 w-11 h-11 rounded-xl bg-wholechain-500 text-white flex items-center justify-center hover:bg-wholechain-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            aria-label="Send message"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>
        {speech.isListening ? (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <span className="inline-flex w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            Dictating in {speech.language} — words appear as you speak. Click the mic to stop.
          </p>
        ) : null}
        {speechError ? (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{speechError}</p>
        ) : null}
      </form>
    </div>
  );
}
