import type { WorkflowContext, WorkflowRun } from "./types";
import { resolveStageMasterDataDefaults } from "./resolve-workflow-defaults";

export function buildWorkflowContextFromRun(run: WorkflowRun): WorkflowContext | undefined {
  const sortedStages = [...run.workflowStages].sort((a, b) => a.order - b.order);
  const activeIndex = sortedStages.findIndex((s) => s.id === run.activeStageId);
  const activeStage = sortedStages[activeIndex];

  if (!activeStage) {
    return undefined;
  }

  const pinnedMasterData = resolveStageMasterDataDefaults(
    run.workflowMasterDataDefaults,
    activeStage.masterDataDefaults
  );

  return {
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    activeStageId: run.activeStageId,
    activeStageIndex: activeIndex,
    activeEventType: activeStage.eventType,
    activeStageLabel: activeStage.label,
    workflowMasterDataDefaults: run.workflowMasterDataDefaults,
    pinnedMasterData,
    stages: sortedStages.map((stage) => {
      const state = run.stageStates.find((s) => s.stageId === stage.id);
      const stagePinned = resolveStageMasterDataDefaults(
        run.workflowMasterDataDefaults,
        stage.masterDataDefaults
      );
      return {
        stageId: stage.id,
        eventType: stage.eventType,
        label: stage.label,
        documentCount: state?.documents.length ?? 0,
        eventsSubmitted: state?.eventsSubmitted ?? 0,
        isActive: stage.id === run.activeStageId,
        pinnedMasterData: stagePinned,
      };
    }),
  };
}
