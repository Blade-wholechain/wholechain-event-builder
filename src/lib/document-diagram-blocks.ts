import type {
  ConfirmationFieldProposal,
  ConfirmationProposalKind,
  DocumentFlowEdge,
  WholechainEventType,
} from "./types";

const DIAGRAM_FENCE = /```wholechain-document-diagram\s*([\s\S]*?)```/gi;

export interface ParsedDiagramNode {
  id: string;
  kind: ConfirmationProposalKind;
  eventType?: WholechainEventType;
  title: string;
  order?: number;
  fields: ConfirmationFieldProposal[];
}

export interface ParsedDocumentDiagram {
  nodes: ParsedDiagramNode[];
  edges: DocumentFlowEdge[];
  summary?: string;
}

function isFieldProposal(value: unknown): value is ConfirmationFieldProposal {
  if (!value || typeof value !== "object") {
    return false;
  }
  const field = value as Record<string, unknown>;
  return (
    typeof field.key === "string" &&
    typeof field.label === "string" &&
    typeof field.value === "string"
  );
}

function normalizeDiagramKind(record: Record<string, unknown>): ConfirmationProposalKind | null {
  const rawKind = record.kind;
  if (rawKind === "event" || rawKind === "product" || rawKind === "location") {
    return rawKind;
  }
  if (typeof record.eventType === "string" && record.eventType.trim()) {
    return "event";
  }
  return null;
}

function coerceDiagramNode(value: unknown): ParsedDiagramNode | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const record = value as Record<string, unknown>;
  const kind = normalizeDiagramKind(record);
  if (!kind) {
    return null;
  }
  if (kind === "event" && typeof record.eventType !== "string") {
    record.eventType = inferEventType(
      typeof record.id === "string" ? record.id : "",
      typeof record.title === "string" ? record.title : ""
    );
  }
  if (
    typeof record.id !== "string" ||
    typeof record.title !== "string" ||
    (record.order !== undefined && typeof record.order !== "number") ||
    !Array.isArray(record.fields) ||
    !record.fields.every(isFieldProposal)
  ) {
    return null;
  }
  return {
    id: record.id,
    kind,
    eventType: record.eventType as WholechainEventType | undefined,
    title: record.title,
    order: record.order as number | undefined,
    fields: record.fields as ConfirmationFieldProposal[],
  };
}

function isDiagramEdge(value: unknown): value is DocumentFlowEdge {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.source === "string" &&
    typeof record.target === "string" &&
    (record.label === undefined || typeof record.label === "string")
  );
}

function parseDiagramJson(raw: string): ParsedDocumentDiagram | null {
  try {
    const parsed = JSON.parse(raw.trim()) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const nodes = record.nodes;
    const edges = record.edges;
    if (!Array.isArray(nodes)) {
      return null;
    }
    const parsedNodes = nodes.map(coerceDiagramNode).filter((node): node is ParsedDiagramNode => node !== null);
    if (!parsedNodes.length || parsedNodes.length !== nodes.length) {
      return null;
    }
    if (!Array.isArray(edges) || !edges.every(isDiagramEdge)) {
      return null;
    }
    return {
      nodes: parsedNodes,
      edges,
      summary: typeof record.summary === "string" ? record.summary : undefined,
    };
  } catch {
    return null;
  }
}

export function parseDocumentDiagramContent(content: string): ParsedDocumentDiagram | null {
  let match: RegExpExecArray | null = null;
  let lastValid: ParsedDocumentDiagram | null = null;

  const fence = new RegExp(DIAGRAM_FENCE.source, DIAGRAM_FENCE.flags);
  while ((match = fence.exec(content)) !== null) {
    const parsed = parseDiagramJson(match[1]);
    if (parsed) {
      lastValid = parsed;
    }
  }

  return lastValid;
}

export function sortDiagramNodes(nodes: ParsedDiagramNode[]): ParsedDiagramNode[] {
  return [...nodes].sort((a, b) => {
    const orderA = a.order ?? 999;
    const orderB = b.order ?? 999;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return a.title.localeCompare(b.title);
  });
}

const EVENT_TYPE_KEYWORDS: WholechainEventType[] = [
  "receive",
  "ship",
  "commission",
  "decommission",
  "transform",
  "aggregation",
  "disaggregation",
];

function inferEventType(id: string, title: string): WholechainEventType {
  const haystack = `${id} ${title}`.toLowerCase();
  for (const eventType of EVENT_TYPE_KEYWORDS) {
    if (haystack.includes(eventType)) {
      return eventType;
    }
  }
  return "receive";
}

/** Add event stubs for IDs referenced in edges but missing from the nodes array. */
export function enrichDiagramWithMissingNodes(
  nodes: ParsedDiagramNode[],
  edges: DocumentFlowEdge[]
): ParsedDiagramNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const maxOrder = nodes.reduce((max, node) => Math.max(max, node.order ?? 0), 0);

  let stubIndex = 0;
  for (const edge of edges) {
    for (const nodeId of [edge.source, edge.target]) {
      if (byId.has(nodeId)) {
        continue;
      }
      const eventType = inferEventType(nodeId, edge.label ?? nodeId);
      const stub: ParsedDiagramNode = {
        id: nodeId,
        kind: "event",
        eventType,
        title: nodeId.replace(/[-_]/g, " "),
        order: maxOrder + stubIndex + 1,
        fields: [
          { key: "Id", label: "Event ID", value: nodeId },
          { key: "EventTime", label: "Event time", value: "" },
          { key: "EventTimeZone", label: "Event timezone", value: "UTC" },
        ],
      };
      byId.set(nodeId, stub);
      stubIndex += 1;
    }
  }

  return sortDiagramNodes([...byId.values()]);
}

export function countDiagramEvents(nodes: ParsedDiagramNode[]): number {
  return nodes.filter((node) => node.kind === "event").length;
}
