import { getEventTypeMeta } from "./event-types";
import type {
  WorkflowDocumentAssignment,
  WorkflowStage,
  WorkflowStageUpload,
} from "./types";
import { WORKFLOW_STAGE_AUTO } from "./types";

export function sortWorkflowStages(stages: WorkflowStage[]): WorkflowStage[] {
  return [...stages].sort((a, b) => a.order - b.order);
}

/** Human-readable stage label for dropdowns and Claude context. */
export function formatWorkflowStageLabel(stage: WorkflowStage, index: number): string {
  const meta = getEventTypeMeta(stage.eventType);
  const custom = stage.label?.trim();
  if (custom) {
    return `Stage ${index + 1}: ${meta.label} — ${custom}`;
  }
  return `Stage ${index + 1}: ${meta.label}`;
}

export function buildWorkflowPipelineRequirementNote(stages: WorkflowStage[]): string {
  const sorted = sortWorkflowStages(stages);
  const stageList = sorted
    .map((stage, index) => `- ${formatWorkflowStageLabel(stage, index)} → **${stage.eventType}**`)
    .join("\n");

  return `\n[Workflow pipeline requirement]
You MUST build one event proposal per stage below (${sorted.length} total). Never skip a stage or suggest only one event type applies.
${stageList}`;
}

export function buildWorkflowDocumentAssignmentNote(
  uploads: WorkflowStageUpload[],
  stages: WorkflowStage[]
): string {
  if (!uploads.length) {
    return buildWorkflowPipelineRequirementNote(stages);
  }

  const sorted = sortWorkflowStages(stages);
  const lines = uploads.map((upload) => {
    const fileName = upload.attachment.name;
    if (upload.assignedStageId === WORKFLOW_STAGE_AUTO) {
      return `- **${fileName}**: Let Wholechain AI decide — use this document as evidence to build proposals for **every** pipeline stage (not just one).`;
    }

    const index = sorted.findIndex((stage) => stage.id === upload.assignedStageId);
    const stage = sorted[index];
    if (!stage) {
      return `- **${fileName}**: assigned to an unknown stage — ask the user to clarify.`;
    }

    return `- **${fileName}**: primary evidence for **${formatWorkflowStageLabel(stage, index)}** — still build proposals for **all** workflow stages.`;
  });

  const instructions =
    "\nRegardless of assignments above: output one wholechain-confirmation proposal per pipeline stage. Never say the document is only one event type or recommend skipping stages.";

  return `${buildWorkflowPipelineRequirementNote(stages)}\n\n[Document-to-stage assignments for this message]\n${lines.join("\n")}${instructions}`;
}

export function isWorkflowStageAssignment(value: WorkflowDocumentAssignment): value is string {
  return value !== WORKFLOW_STAGE_AUTO;
}
