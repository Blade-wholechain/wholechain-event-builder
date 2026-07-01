"use client";

import { useState } from "react";
import { Loader2, Sparkles, X } from "lucide-react";
import type { AppConfig, WholechainEventType, WorkflowDefinition } from "@/lib/types";
import { getEventTypeMeta } from "@/lib/event-types";
import { createEmptyWorkflow, createWorkflowStage, saveWorkflow } from "@/lib/workflow-storage";
import { DocumentUpload } from "../DocumentUpload";
import type { ChatAttachment } from "@/lib/types";
import { WorkflowBuilder } from "./WorkflowBuilder";

interface WorkflowSuggestPanelProps {
  config: AppConfig;
  onCancel: () => void;
  onSaved: (workflow: WorkflowDefinition) => void;
}

interface SuggestedStage {
  eventType: WholechainEventType;
  label?: string;
  rationale?: string;
}

export function WorkflowSuggestPanel({ config, onCancel, onSaved }: WorkflowSuggestPanelProps) {
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<SuggestedStage[] | null>(null);
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowDefinition | null>(null);

  const runSuggest = async () => {
    if (!config.anthropicApiKey.trim()) {
      setError("Add your Claude API key in Settings first.");
      return;
    }

    if (!attachments.length && !description.trim()) {
      setError("Upload at least one document or enter a description.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/workflow/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attachments,
          description,
          claudeModel: config.claudeModel,
          anthropicApiKey: config.anthropicApiKey,
        }),
      });

      const data = (await response.json()) as {
        summary?: string;
        suggestedStages?: SuggestedStage[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Suggestion failed");
      }

      setSummary(data.summary ?? "");
      setSuggested(data.suggestedStages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suggestion failed");
    } finally {
      setIsLoading(false);
    }
  };

  const openBuilderFromSuggestion = () => {
    if (!suggested?.length) return;

    const workflow = createEmptyWorkflow("ai-suggested");
    workflow.stages = suggested.map((stage, index) =>
      createWorkflowStage(stage.eventType, index, stage.label)
    );
    setEditingWorkflow(workflow);
  };

  if (editingWorkflow) {
    return (
      <WorkflowBuilder
        workflow={editingWorkflow}
        config={config}
        onSave={(saved) => onSaved(saved)}
        onCancel={() => setEditingWorkflow(null)}
      />
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-wholechain-500" />
            Suggest workflow from documents
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Upload sample documents and Claude will propose an event pipeline you can edit and save.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <DocumentUpload attachments={attachments} onChange={setAttachments} />

      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
          Context (optional)
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="e.g. These are a packing statement and landing document for our import process"
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-950 resize-none"
        />
      </div>

      <button
        type="button"
        onClick={() => {
          void runSuggest().catch((error) => {
            console.error("Workflow suggestion failed:", error);
            setError(error instanceof Error ? error.message : "Suggestion failed");
          });
        }}
        disabled={isLoading}
        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 disabled:opacity-50"
      >
        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        Analyze and suggest workflow
      </button>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {summary && suggested && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300">{summary}</p>
          <div className="space-y-2">
            {suggested.map((stage, index) => {
              const meta = getEventTypeMeta(stage.eventType);
              return (
                <div
                  key={`${stage.eventType}-${index}`}
                  className="flex gap-3 items-start text-sm rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2"
                >
                  <span className="font-mono text-xs text-slate-400 w-5">{index + 1}.</span>
                  <div>
                    <span className={`font-medium ${meta.colorClass}`}>
                      {stage.label || meta.label}
                    </span>
                    <span className="text-slate-400 mx-1">({stage.eventType})</span>
                    {stage.rationale && (
                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                        {stage.rationale}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={openBuilderFromSuggestion}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
          >
            Edit and save workflow
          </button>
        </div>
      )}
    </div>
  );
}
