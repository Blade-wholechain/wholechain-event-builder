"use client";

import { useEffect, useState } from "react";
import { Copy, GitBranch, Pencil, Play, Plus, Sparkles, Trash2 } from "lucide-react";
import type { WorkflowDefinition } from "@/lib/types";
import { formatWorkflowStagesSummary } from "@/lib/event-types";
import {
  deleteWorkflow,
  duplicateWorkflow,
  loadWorkflows,
} from "@/lib/workflow-storage";
import { PipelineBar } from "./PipelineBar";

function workflowHasPinnedDefaults(workflow: WorkflowDefinition): boolean {
  if (workflow.masterDataDefaults) return true;
  return workflow.stages.some((s) => Boolean(s.masterDataDefaults));
}

interface WorkflowLibraryProps {
  onNewManual: () => void;
  onSuggest: () => void;
  onEdit: (workflow: WorkflowDefinition) => void;
  onRun: (workflow: WorkflowDefinition) => void;
  refreshKey?: number;
}

export function WorkflowLibrary({
  onNewManual,
  onSuggest,
  onEdit,
  onRun,
  refreshKey = 0,
}: WorkflowLibraryProps) {
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);

  useEffect(() => {
    setWorkflows(loadWorkflows());
  }, [refreshKey]);

  const handleDelete = (id: string, name: string) => {
    if (!confirm(`Delete workflow "${name}"?`)) return;
    deleteWorkflow(id);
    setWorkflows(loadWorkflows());
  };

  const handleDuplicate = (id: string) => {
    duplicateWorkflow(id);
    setWorkflows(loadWorkflows());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Workflows</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Saved event pipelines that guide Claude when processing documents.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onSuggest}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Sparkles className="w-4 h-4" />
            Suggest from docs
          </button>
          <button
            type="button"
            onClick={onNewManual}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
          >
            <Plus className="w-4 h-4" />
            New workflow
          </button>
        </div>
      </div>

      {workflows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 p-12 text-center">
          <GitBranch className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <h3 className="text-base font-medium text-slate-900 dark:text-slate-100 mb-2">
            No workflows yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Create a pipeline like Commission → Receive → Ship so Claude knows what each document
            represents when you run it.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onNewManual}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
            >
              <Plus className="w-4 h-4" />
              Build manually
            </button>
            <button
              type="button"
              onClick={onSuggest}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
            >
              <Sparkles className="w-4 h-4" />
              Suggest from documents
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          {workflows.map((workflow) => (
            <div
              key={workflow.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    {workflow.name}
                  </h3>
                  {workflow.description && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {workflow.description}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                    {workflow.stages.length} stage{workflow.stages.length !== 1 ? "s" : ""} ·{" "}
                    {workflow.source === "ai-suggested" ? "AI suggested" : "Manual"}
                    {workflowHasPinnedDefaults(workflow) && " · Pinned products/locations"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onRun(workflow)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Run
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(workflow)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(workflow.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(workflow.id, workflow.name)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <PipelineBar stages={workflow.stages} />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-3">
                {formatWorkflowStagesSummary(workflow.stages)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
