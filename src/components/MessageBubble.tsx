"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, User, Wrench } from "lucide-react";
import type { ApiTurnDebug, ChatMessage, ConfirmationProposal, IntegrationCallDebug } from "@/lib/types";
import type { Components } from "react-markdown";
import { normalizeMarkdownTables } from "@/lib/normalize-markdown-tables";
import { parseAssistantMessageContent, sortConfirmationProposals } from "@/lib/confirmation-blocks";
import { ApiRequestInspector } from "./ApiRequestInspector";
import { IntegrationSubmitInspector } from "./IntegrationSubmitInspector";
import { ConfirmationProposalGroup } from "./ConfirmationProposalGroup";

interface MessageBubbleProps {
  message: ChatMessage;
  toolCalls?: string[];
  integrationCalls?: IntegrationCallDebug[];
  /** True when a claimed submit was blocked because no Integration write succeeded. */
  blockedFalseSuccess?: boolean;
  apiDebug?: ApiTurnDebug;
  apiDebugPending?: boolean;
  apiDebugError?: string;
  confirmedProposalIds?: Set<string>;
  submittedProposalIds?: Set<string>;
  proposalEdits?: Record<string, ConfirmationProposal>;
  focusProposalId?: string | null;
  onFocusProposal?: (proposalId: string | null) => void;
  onConfirmProposal?: (
    messageId: string,
    proposal: ConfirmationProposal,
    remaining: ConfirmationProposal[]
  ) => void;
  onUnconfirmProposal?: (
    messageId: string,
    proposal: ConfirmationProposal,
    allInGroup: ConfirmationProposal[]
  ) => void;
  onSubmitAllProposals?: (messageId: string, proposals: ConfirmationProposal[]) => void;
}

const markdownComponents: Components = {
  table: ({ children, ...props }) => (
    <div className="table-wrapper">
      <table className="md-table" {...props}>
        {children}
      </table>
    </div>
  ),
  th: ({ children, ...props }) => (
    <th className="md-table__cell md-table__cell--head" {...props}>
      {children}
    </th>
  ),
  td: ({ children, ...props }) => (
    <td className="md-table__cell" {...props}>
      {children}
    </td>
  ),
};

export function MessageBubble({
  message,
  toolCalls,
  integrationCalls,
  blockedFalseSuccess,
  apiDebug,
  apiDebugPending,
  apiDebugError,
  confirmedProposalIds,
  submittedProposalIds,
  proposalEdits,
  focusProposalId,
  onFocusProposal,
  onConfirmProposal,
  onUnconfirmProposal,
  onSubmitAllProposals,
}: MessageBubbleProps) {
  const isUser = message.role === "user";
  const showApiInspector = isUser && (apiDebugPending || apiDebug || apiDebugError);
  const parsed =
    !isUser ? parseAssistantMessageContent(message.content) : { markdown: message.content, confirmations: [] };

  const bubble = (
    <div
      className={`rounded-2xl px-4 py-3 text-left ${
        isUser
          ? "inline-block bg-wholechain-500 text-white rounded-tr-sm"
              : "block w-full bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-sm dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
      }`}
    >
      {message.attachments?.length ? (
        <div className={`mb-2 text-xs ${isUser ? "text-blue-100" : "text-slate-500"}`}>
          {message.attachments.map((a) => (
            <span key={a.id} className="inline-block mr-2 px-2 py-0.5 rounded bg-black/10">
              📎 {a.name}
            </span>
          ))}
        </div>
      ) : null}

      {isUser ? (
        <p className="whitespace-pre-wrap text-sm">{message.content}</p>
      ) : (
        <div className="markdown-body text-sm">
          {parsed.markdown ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {normalizeMarkdownTables(parsed.markdown)}
            </ReactMarkdown>
          ) : null}
          {parsed.confirmations.flatMap((block) => {
            const proposals = sortConfirmationProposals(block.proposals);
            if (!proposals.length) {
              return [];
            }
            return [
              <ConfirmationProposalGroup
                key={`${message.id}-proposal-group`}
                messageId={message.id}
                proposals={proposals}
                confirmedProposalIds={confirmedProposalIds ?? new Set()}
                submittedProposalIds={submittedProposalIds ?? new Set()}
                proposalEdits={proposalEdits ?? {}}
                focusProposalId={focusProposalId ?? null}
                onFocusProposal={onFocusProposal ?? (() => {})}
                onConfirm={onConfirmProposal ?? (() => {})}
                onUnconfirm={onUnconfirmProposal ?? (() => {})}
                onSubmitAll={onSubmitAllProposals ?? (() => {})}
              />,
            ];
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
          isUser ? "bg-wholechain-500 text-white" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
        }`}
      >
        {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
      </div>

      <div className={`flex-1 min-w-0 ${isUser ? "max-w-[85%]" : "max-w-full"}`}>
        {isUser ? (
          <div className="flex flex-col items-end gap-2">
            {bubble}
            {showApiInspector ? (
              <ApiRequestInspector
                debug={apiDebug}
                pending={apiDebugPending}
                error={apiDebugError}
              />
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            {blockedFalseSuccess ? (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
              >
                Submission not verified — no successful Wholechain Integration write was
                recorded for this reply. Nothing was accepted by the API unless a request
                log below shows HTTP success.
              </div>
            ) : null}
            {bubble}
            {integrationCalls?.length ? (
              <IntegrationSubmitInspector calls={integrationCalls} />
            ) : null}
          </div>
        )}

        {toolCalls?.length ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {toolCalls.map((tool, index) => (
              <span
                key={`${tool}-${index}`}
                className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full"
              >
                <Wrench className="w-3 h-3" />
                {tool}
              </span>
            ))}
          </div>
        ) : null}

        <p className={`text-[10px] text-slate-400 dark:text-slate-500 mt-1 ${isUser ? "text-right" : ""}`}>
          {new Date(message.timestamp).toLocaleTimeString()}
        </p>
      </div>
    </div>
  );
}
