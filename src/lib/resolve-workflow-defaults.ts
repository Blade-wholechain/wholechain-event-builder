import type {
  WorkflowMasterDataDefaults,
  WorkflowLocationDefaults,
  MasterDataRef,
  WorkflowContext,
} from "./types";

function hasRefs(refs?: MasterDataRef[]): boolean {
  return Boolean(refs?.length);
}

function hasLocationDefaults(locations?: WorkflowLocationDefaults): boolean {
  if (!locations) return false;
  return Boolean(
    locations.location || locations.shipFromLocation || locations.shipToLocation
  );
}

function mergeLocationDefaults(
  workflow?: WorkflowLocationDefaults,
  stage?: WorkflowLocationDefaults
): WorkflowLocationDefaults | undefined {
  const merged: WorkflowLocationDefaults = {
    location: stage?.location ?? workflow?.location,
    shipFromLocation: stage?.shipFromLocation ?? workflow?.shipFromLocation,
    shipToLocation: stage?.shipToLocation ?? workflow?.shipToLocation,
  };

  return hasLocationDefaults(merged) ? merged : undefined;
}

/** Stage-specific values override workflow-wide defaults per field. */
export function resolveStageMasterDataDefaults(
  workflowDefaults?: WorkflowMasterDataDefaults,
  stageDefaults?: WorkflowMasterDataDefaults
): WorkflowMasterDataDefaults | undefined {
  if (!workflowDefaults && !stageDefaults) {
    return undefined;
  }

  const merged: WorkflowMasterDataDefaults = {
    products: stageDefaults?.products ?? workflowDefaults?.products,
    inputProducts: stageDefaults?.inputProducts ?? workflowDefaults?.inputProducts,
    outputProducts: stageDefaults?.outputProducts ?? workflowDefaults?.outputProducts,
    locations: mergeLocationDefaults(workflowDefaults?.locations, stageDefaults?.locations),
  };

  const hasAny =
    hasRefs(merged.products) ||
    hasRefs(merged.inputProducts) ||
    hasRefs(merged.outputProducts) ||
    hasLocationDefaults(merged.locations);

  return hasAny ? merged : undefined;
}

export function formatMasterDataRef(ref: MasterDataRef): string {
  return `${ref.name} (${ref.id})`;
}

export function formatMasterDataDefaultsInline(
  defaults?: WorkflowMasterDataDefaults
): string | null {
  if (!defaults) return null;

  const parts: string[] = [];

  if (defaults.products?.length) {
    parts.push(`Product(s): ${defaults.products.map(formatMasterDataRef).join(", ")}`);
  }
  if (defaults.inputProducts?.length) {
    parts.push(`Input product(s): ${defaults.inputProducts.map(formatMasterDataRef).join(", ")}`);
  }
  if (defaults.outputProducts?.length) {
    parts.push(`Output product(s): ${defaults.outputProducts.map(formatMasterDataRef).join(", ")}`);
  }

  const loc = defaults.locations;
  if (loc?.location) {
    parts.push(`Location: ${formatMasterDataRef(loc.location)}`);
  }
  if (loc?.shipFromLocation) {
    parts.push(`Ship-from: ${formatMasterDataRef(loc.shipFromLocation)}`);
  }
  if (loc?.shipToLocation) {
    parts.push(`Ship-to: ${formatMasterDataRef(loc.shipToLocation)}`);
  }

  return parts.length ? parts.join(" · ") : null;
}

export function formatPinnedMasterDataForPrompt(
  defaults: WorkflowMasterDataDefaults,
  eventType: string,
  options?: { isActiveStage?: boolean }
): string {
  const inline = formatMasterDataDefaultsInline(defaults);
  if (!inline) return "";

  const isActive = options?.isActiveStage ?? false;

  if (isActive) {
    return `
### REQUIRED master data for the active ${eventType} stage

The user configured this saved workflow with specific Wholechain IDs for the **current** stage. **You must use these IDs** when building the event unless the document clearly contradicts them or the user explicitly asks to change them.

- Do **not** run open-ended product/location matching for IDs that are already pinned below — treat these as pre-confirmed.
- Still call get_products / get_locations only if you need to validate an ID exists or fill in a field that is not pinned.
- Present pinned IDs in your confirmation block and ask the user to confirm before submitting.

${inline.split(" · ").map((part) => `- ${part}`).join("\n")}`;
  }

  return `
Pinned for this ${eventType} stage: ${inline}`;
}

/** Short prefix injected into user messages so workflow context survives chat history trimming. */
export function buildWorkflowMessagePrefix(context: WorkflowContext): string {
  const stageLabel = context.activeStageLabel ? ` "${context.activeStageLabel}"` : "";
  const pinned = formatMasterDataDefaultsInline(context.pinnedMasterData);
  const pinnedNote = pinned ? `\nConfigured IDs for this stage: ${pinned}` : "";

  const pipeline = context.stages
    .map((s, i) => {
      const label = s.label ? ` (${s.label})` : "";
      const active = s.isActive ? " [ACTIVE]" : "";
      const stagePinned = formatMasterDataDefaultsInline(s.pinnedMasterData);
      const ids = stagePinned ? ` — ${stagePinned}` : "";
      return `  ${i + 1}. ${s.eventType}${label}${active}${ids}`;
    })
    .join("\n");

  return `[Workflow run: "${context.workflowName}"
Pipeline:
${pipeline}
Chat focus (UI hint): ${context.activeEventType}${stageLabel} (stage ${context.activeStageIndex + 1} of ${context.stages.length})${pinnedNote}
Document-to-stage assignments in each message override chat focus when present.]
`;
}
