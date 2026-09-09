export type WholechainEnvironment = "sandbox" | "production";

import { DEFAULT_CLAUDE_MODEL } from "./claude-models";

export interface WholechainConfig {
  environment: WholechainEnvironment;
  apiKey: string;
}

/** User-facing app settings stored in localStorage */
export type ContextMode = "full" | "recent" | "minimal";

export interface AppConfig extends WholechainConfig {
  /** Claude API key — stored in browser localStorage, sent to the server per request. */
  anthropicApiKey: string;
  claudeModel: string;
  /** Reduce tokens sent to Claude on each request. Recommended on. */
  tokenSaverMode: boolean;
  darkMode: boolean;
  /**
   * How much chat history to include in each API call.
   * Claude has no server-side memory — the app must send context each time.
   * Use "recent" or "minimal" to avoid resending the entire conversation.
   */
  contextMode: ContextMode;
  /** Global Fishing Watch API access token, used by the vessel home-port lookup. */
  gfwApiToken: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mediaType: string;
  base64: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachment[];
  timestamp: number;
}

/** Parsed from ```wholechain-confirmation blocks — rendered as editable tables in the UI. */
export interface ConfirmationFieldProposal {
  key: string;
  label: string;
  value: string;
}

export type ConfirmationProposalKind = "event" | "product" | "location";

export interface ConfirmationProposal {
  id: string;
  title: string;
  kind: ConfirmationProposalKind;
  /** Required when kind is "event". */
  eventType?: string;
  /** Pipeline / confirmation order (1-based). */
  stageOrder?: number;
  /** Alias for stageOrder when not workflow-related. */
  order?: number;
  fields: ConfirmationFieldProposal[];
}

/** @deprecated Use ConfirmationProposal */
export type EventFieldProposal = ConfirmationFieldProposal;
/** @deprecated Use ConfirmationProposal */
export type EventConfirmationProposal = ConfirmationProposal;

export interface ConfirmationBlock {
  proposals: ConfirmationProposal[];
}

/** @deprecated Use ConfirmationBlock */
export type EventConfirmationBlock = ConfirmationBlock;

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
}

export interface AnthropicRequestSnapshot {
  model: string;
  max_tokens: number;
  system: string;
  tools: unknown[];
  messages: unknown[];
}

export interface ApiRequestRound {
  round: number;
  usage: TokenUsage;
  request: AnthropicRequestSnapshot;
}

export interface ApiTurnDebug {
  model: string;
  rounds: ApiRequestRound[];
  totalUsage: TokenUsage;
}

export interface ProductSummary {
  id: string;
  name: string;
  externalIdentifier?: string;
  gtin?: string;
  description?: string;
  simpleUnitOfMeasurement?: string;
}

export interface LocationSummary {
  id: string;
  name: string;
  externalIdentifier?: string;
  tradePartnerName?: string;
  tradePartnerId?: string;
  gln?: string;
  address?: {
    city?: string;
    state?: string;
    country?: string;
    displayAddress?: string;
  };
}

/** Single inventory snapshot for a lot at a location (from GET /Integration/Inventory). */
export interface InventoryRecord {
  locationId: string;
  locationName: string;
  quantityAvailable: number;
  eventDate: string;
}

export interface InventoryLot {
  lotSerial: string;
  inventory: InventoryRecord[];
}

export interface InventoryProduct {
  productId: string;
  productName: string;
  lots: InventoryLot[];
}

export interface InventoryResponse {
  products: InventoryProduct[];
}

export interface InventoryQuery {
  productIds?: string[];
  locationIds?: string[];
}

export interface IntegrationSubmitResult {
  ok: boolean;
  status: number;
  statusText: string;
  bodyText: string;
  json: unknown | null;
}

/** Captured Wholechain Integration API call for debug display in the UI. */
export interface IntegrationCallDebug {
  id: string;
  label: string;
  method: "POST" | "DELETE" | "GET";
  path: string;
  url: string;
  requestBody: unknown;
  status: number;
  statusText: string;
  ok: boolean;
  response: unknown;
  rawResponse: string;
  nodeIds: string[];
}

export const WHOLECHAIN_INTEGRATION_BASE: Record<WholechainEnvironment, string> = {
  production: "https://connect.wholechain.com/Integration",
  sandbox: "https://connect-sandbox.wholechain.com/Integration",
};

export const WHOLECHAIN_CONNECT_BASE: Record<WholechainEnvironment, string> = {
  production: "https://connect.wholechain.com",
  sandbox: "https://connect-sandbox.wholechain.com",
};

export const DEFAULT_WHOLECHAIN_CONFIG: WholechainConfig = {
  environment: "sandbox",
  apiKey: "",
};

export const DEFAULT_APP_CONFIG: AppConfig = {
  ...DEFAULT_WHOLECHAIN_CONFIG,
  anthropicApiKey: "",
  claudeModel: DEFAULT_CLAUDE_MODEL,
  tokenSaverMode: true,
  darkMode: false,
  contextMode: "recent",
  gfwApiToken: "",
};

/** Ensures saved/localStorage settings always include new fields with defaults. */
export function normalizeAppConfig(partial?: Partial<AppConfig>): AppConfig {
  return {
    ...DEFAULT_APP_CONFIG,
    ...partial,
    environment: partial?.environment ?? DEFAULT_APP_CONFIG.environment,
    apiKey: partial?.apiKey ?? DEFAULT_APP_CONFIG.apiKey,
    anthropicApiKey: partial?.anthropicApiKey ?? DEFAULT_APP_CONFIG.anthropicApiKey,
    claudeModel: partial?.claudeModel ?? DEFAULT_APP_CONFIG.claudeModel,
    tokenSaverMode: partial?.tokenSaverMode ?? DEFAULT_APP_CONFIG.tokenSaverMode,
    darkMode: partial?.darkMode ?? DEFAULT_APP_CONFIG.darkMode,
    contextMode: partial?.contextMode ?? DEFAULT_APP_CONFIG.contextMode,
    gfwApiToken: partial?.gfwApiToken ?? DEFAULT_APP_CONFIG.gfwApiToken,
  };
}

export const SETTINGS_STORAGE_KEY = "wholechain-receive-chat-settings";

export type WholechainEventType =
  | "receive"
  | "ship"
  | "commission"
  | "decommission"
  | "transform"
  | "aggregation"
  | "disaggregation";

export interface WorkflowStage {
  id: string;
  eventType: WholechainEventType;
  label?: string;
  order: number;
  /** Stage-specific product/location defaults (override workflow-wide defaults). */
  masterDataDefaults?: WorkflowMasterDataDefaults;
}

export interface MasterDataRef {
  id: string;
  name: string;
}

export interface WorkflowLocationDefaults {
  location?: MasterDataRef;
  shipFromLocation?: MasterDataRef;
  shipToLocation?: MasterDataRef;
}

export interface WorkflowMasterDataDefaults {
  products?: MasterDataRef[];
  inputProducts?: MasterDataRef[];
  outputProducts?: MasterDataRef[];
  locations?: WorkflowLocationDefaults;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  stages: WorkflowStage[];
  /** Defaults applied to all stages unless a stage overrides them. */
  masterDataDefaults?: WorkflowMasterDataDefaults;
  createdAt: number;
  updatedAt: number;
  source: "manual" | "ai-suggested";
}

export interface WorkflowStageDocument {
  id: string;
  name: string;
  uploadedAt: number;
}

/** User assigns a document to a pipeline stage, or leaves classification to Claude. */
export const WORKFLOW_STAGE_AUTO = "auto" as const;
export type WorkflowDocumentAssignment = typeof WORKFLOW_STAGE_AUTO | string;

export interface WorkflowStageUpload {
  attachment: ChatAttachment;
  assignedStageId: WorkflowDocumentAssignment;
}

export interface WorkflowStageRunState {
  stageId: string;
  documents: WorkflowStageDocument[];
  eventsSubmitted: number;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  workflowName: string;
  workflowStages: WorkflowStage[];
  workflowMasterDataDefaults?: WorkflowMasterDataDefaults;
  activeStageId: string;
  stageStates: WorkflowStageRunState[];
  /** Documents uploaded without a stage assignment — Claude should propose mapping. */
  unassignedDocuments?: WorkflowStageDocument[];
  messages: ChatMessage[];
  status: "in_progress" | "completed";
  startedAt: number;
}

export interface WorkflowContextStageSummary {
  stageId: string;
  eventType: WholechainEventType;
  label?: string;
  documentCount: number;
  eventsSubmitted: number;
  isActive: boolean;
  /** Resolved pinned products/locations for this stage (workflow-wide + stage overrides). */
  pinnedMasterData?: WorkflowMasterDataDefaults;
}

export interface WorkflowContext {
  workflowId: string;
  workflowName: string;
  activeStageId: string;
  activeStageIndex: number;
  activeEventType: WholechainEventType;
  activeStageLabel?: string;
  stages: WorkflowContextStageSummary[];
  /** Workflow-wide defaults before stage overrides. */
  workflowMasterDataDefaults?: WorkflowMasterDataDefaults;
  /** Resolved defaults for the active stage (workflow-wide + stage-specific). */
  pinnedMasterData?: WorkflowMasterDataDefaults;
}

export const WORKFLOWS_STORAGE_KEY = "wholechain-workflows";
export const WORKFLOW_RUNS_STORAGE_KEY = "wholechain-workflow-runs";
export const MAX_WORKFLOW_RUNS = 10;

export type DocumentFlowStatus = "draft" | "partially_submitted" | "submitted";

export interface DocumentFlowNode {
  id: string;
  kind: "event" | "product" | "location";
  eventType?: WholechainEventType;
  title: string;
  order?: number;
  position: { x: number; y: number };
  fields: ConfirmationFieldProposal[];
  confirmed: boolean;
  submitted: boolean;
  wholechainEventId?: string;
  submitError?: string;
}

export interface DocumentFlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface DocumentFlow {
  id: string;
  name: string;
  documentNames: string[];
  nodes: DocumentFlowNode[];
  edges: DocumentFlowEdge[];
  status: DocumentFlowStatus;
  createdAt: number;
  updatedAt: number;
}

export const DOCUMENT_FLOWS_STORAGE_KEY = "wholechain-document-flows";
export const MAX_DOCUMENT_FLOWS = 20;

/** A port visited by a vessel, ranked by how often/long it was visited. */
export interface GfwPortSummary {
  name: string;
  id?: string;
  flag?: string;
  visitCount: number;
  totalDurationHrs: number;
}

/** Result of inferring a vessel's home port from its Global Fishing Watch port-visit history. */
export interface GfwVesselHomePortResult {
  imo: string;
  shipname?: string;
  flag?: string;
  callsign?: string;
  vesselIds?: string[];
  inferredHomePort?: GfwPortSummary | null;
  portVisitCount?: number;
  topPorts?: GfwPortSummary[];
  error?: string;
}
