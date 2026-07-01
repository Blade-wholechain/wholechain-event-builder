"use client";

import { useCallback, useState } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import type { AppConfig, WorkflowDefinition, WorkflowRun } from "@/lib/types";
import { getEventTypeMeta } from "@/lib/event-types";
import { buildWorkflowContextFromRun } from "@/lib/workflow-context";
import { resolveStageMasterDataDefaults, formatMasterDataRef } from "@/lib/resolve-workflow-defaults";
import { formatWorkflowStageLabel, sortWorkflowStages } from "@/lib/workflow-documents";
import { createWorkflowRun, saveWorkflowRun } from "@/lib/workflow-storage";
import { WORKFLOW_STAGE_AUTO, type WorkflowDocumentAssignment } from "@/lib/types";
import { ChatInterface } from "../ChatInterface";
import { PipelineBar } from "./PipelineBar";

interface WorkflowRunViewProps {
  workflow: WorkflowDefinition;
  config: AppConfig;
  modelLabel: string;
  existingRun?: WorkflowRun;
  onEndRun: () => void;
}

function getWorkflowWelcomeMessage(workflowName: string, hasPinned: boolean): string {
  const pinnedNote = hasPinned
    ? " Your configured product/location IDs are included with every message."
    : "";
  return `You're running workflow **${workflowName}**.

Upload one or more documents below. For each file you can assign a primary stage or choose **Let Wholechain AI decide**.

Wholechain AI will build proposals for **every stage** in this pipeline (plus any new products/locations). Confirm each table **in order** — confirming locks it and unlocks the next. When all are confirmed, click **Submit all to Wholechain**. Edit any confirmed table to unlock it again.${pinnedNote}`;
}

export function WorkflowRunView({
  workflow,
  config,
  modelLabel,
  existingRun,
  onEndRun,
}: WorkflowRunViewProps) {
  const [run, setRun] = useState<WorkflowRun | null>(() => {
    try {
      if (existingRun && existingRun.workflowId === workflow.id) {
        return existingRun;
      }
      return createWorkflowRun(workflow);
    } catch (error) {
      console.error("Failed to start workflow run:", error);
      return null;
    }
  });

  const persistRun = useCallback((updater: WorkflowRun | ((prev: WorkflowRun) => WorkflowRun)) => {
    setRun((prev) => {
      if (!prev) return prev;
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveWorkflowRun(next);
      return next;
    });
  }, []);

  if (!run) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 p-6 text-sm text-red-800 dark:text-red-200">
        Could not start this workflow run. Make sure the workflow has at least one stage.
        <button
          type="button"
          onClick={onEndRun}
          className="block mt-4 text-wholechain-600 dark:text-wholechain-400 hover:underline"
        >
          Back to workflows
        </button>
      </div>
    );
  }

  const activeStage = run.workflowStages.find((s) => s.id === run.activeStageId);
  const activeState = run.stageStates.find((s) => s.stageId === run.activeStageId);
  const activeMeta = activeStage ? getEventTypeMeta(activeStage.eventType) : null;

  const selectStage = (stageId: string) => {
    persistRun((prev) => ({ ...prev, activeStageId: stageId }));
  };

  const endRun = () => {
    persistRun((prev) => ({ ...prev, status: "completed" }));
    onEndRun();
  };

  const handleDocumentUploaded = (
    fileName: string,
    docId: string,
    assignment: WorkflowDocumentAssignment
  ) => {
    const doc = { id: docId, name: fileName, uploadedAt: Date.now() };
    persistRun((prev) => {
      if (assignment === WORKFLOW_STAGE_AUTO) {
        return {
          ...prev,
          unassignedDocuments: [...(prev.unassignedDocuments ?? []), doc],
        };
      }

      return {
        ...prev,
        stageStates: prev.stageStates.map((state) =>
          state.stageId === assignment
            ? { ...state, documents: [...state.documents, doc] }
            : state
        ),
      };
    });
  };

  const handleEventSubmitted = () => {
    persistRun((prev) => ({
      ...prev,
      stageStates: prev.stageStates.map((state) => {
        if (state.stageId !== prev.activeStageId) return state;
        return { ...state, eventsSubmitted: state.eventsSubmitted + 1 };
      }),
    }));
  };

  const workflowContext = buildWorkflowContextFromRun(run);
  const pinnedDefaults = resolveStageMasterDataDefaults(
    run.workflowMasterDataDefaults,
    activeStage?.masterDataDefaults
  );
  const sortedStages = sortWorkflowStages(run.workflowStages);
  const totalDocuments =
    run.stageStates.reduce((sum, state) => sum + state.documents.length, 0) +
    (run.unassignedDocuments?.length ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onEndRun}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to workflows
        </button>
        <button
          type="button"
          onClick={endRun}
          className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          End run
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">{run.workflowName}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Click a stage to focus the chat — assign documents to stages when uploading
          </p>
        </div>
        <PipelineBar
          stages={run.workflowStages}
          activeStageId={run.activeStageId}
          onStageClick={selectStage}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm h-fit space-y-4">
          <div>
            <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-3">
              Chat focus
            </h3>
            {activeStage && activeMeta && (
              <div
                className={`rounded-lg border px-3 py-2 ${activeMeta.borderClass} ${activeMeta.bgClass}`}
              >
                <p className={`font-medium text-sm ${activeMeta.colorClass}`}>
                  {activeStage.label || activeMeta.label}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatWorkflowStageLabel(
                    activeStage,
                    sortedStages.findIndex((s) => s.id === activeStage.id)
                  )}
                </p>
              </div>
            )}
          </div>

          <dl className="text-xs space-y-2 text-slate-600 dark:text-slate-400">
            <div className="flex justify-between">
              <dt>Documents uploaded</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{totalDocuments}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Events submitted (active stage)</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {activeState?.eventsSubmitted ?? 0}
              </dd>
            </div>
          </dl>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Documents by stage
            </p>
            {sortedStages.map((stage, index) => {
              const state = run.stageStates.find((s) => s.stageId === stage.id);
              const meta = getEventTypeMeta(stage.eventType);
              return (
                <div key={stage.id} className="space-y-1">
                  <p className={`text-xs font-medium ${meta.colorClass}`}>
                    {formatWorkflowStageLabel(stage, index)}
                    <span className="text-slate-400 font-normal ml-1">
                      ({state?.documents.length ?? 0})
                    </span>
                  </p>
                  {state && state.documents.length > 0 && (
                    <ul className="space-y-1 pl-2">
                      {state.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 truncate"
                        >
                          <FileText className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{doc.name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {(run.unassignedDocuments?.length ?? 0) > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  Awaiting Wholechain AI mapping ({run.unassignedDocuments!.length})
                </p>
                <ul className="space-y-1 pl-2">
                  {run.unassignedDocuments!.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 truncate"
                    >
                      <FileText className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate">{doc.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {pinnedDefaults && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pinned for focused stage
              </p>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                {pinnedDefaults.products?.map((p) => (
                  <li key={p.id}>Product: {formatMasterDataRef(p)}</li>
                ))}
                {pinnedDefaults.inputProducts?.map((p) => (
                  <li key={`in-${p.id}`}>Input: {formatMasterDataRef(p)}</li>
                ))}
                {pinnedDefaults.outputProducts?.map((p) => (
                  <li key={`out-${p.id}`}>Output: {formatMasterDataRef(p)}</li>
                ))}
                {pinnedDefaults.locations?.location && (
                  <li>Location: {formatMasterDataRef(pinnedDefaults.locations.location)}</li>
                )}
                {pinnedDefaults.locations?.shipFromLocation && (
                  <li>Ship-from: {formatMasterDataRef(pinnedDefaults.locations.shipFromLocation)}</li>
                )}
                {pinnedDefaults.locations?.shipToLocation && (
                  <li>Ship-to: {formatMasterDataRef(pinnedDefaults.locations.shipToLocation)}</li>
                )}
              </ul>
            </div>
          )}
        </aside>

        <ChatInterface
          config={config}
          modelLabel={modelLabel}
          workflowRun={run}
          workflowContext={workflowContext}
          welcomeMessage={getWorkflowWelcomeMessage(
            run.workflowName,
            Boolean(pinnedDefaults || run.workflowMasterDataDefaults)
          )}
          onWorkflowRunMessagesChange={(messages) =>
            persistRun((prev) => ({ ...prev, messages }))
          }
          onDocumentUploaded={handleDocumentUploaded}
          onWorkflowEventSubmitted={handleEventSubmitted}
        />
      </div>
    </div>
  );
}
