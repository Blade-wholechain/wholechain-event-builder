import type { DocumentFlowEdge, DocumentFlowNode } from "./types";

export function normalizeNodeKind(
  node: Pick<DocumentFlowNode, "kind" | "eventType" | "fields">
): DocumentFlowNode["kind"] {
  if (node.kind === "event" || node.kind === "product" || node.kind === "location") {
    return node.kind;
  }
  if (node.eventType) {
    return "event";
  }
  const keys = new Set(node.fields.map((field) => field.key));
  if (
    keys.has("tradePartnerId") ||
    keys.has("addressLine1") ||
    keys.has("city")
  ) {
    return "location";
  }
  if (
    keys.has("simpleUnitOfMeasurement") ||
    keys.has("productIdentifierType") ||
    keys.has("sharingPolicy")
  ) {
    return "product";
  }
  return "event";
}

export function normalizeDocumentFlowNode(node: DocumentFlowNode): DocumentFlowNode {
  const kind = normalizeNodeKind(node);
  return { ...node, kind };
}

export function getEventNodes(nodes: DocumentFlowNode[]): DocumentFlowNode[] {
  return nodes
    .map(normalizeDocumentFlowNode)
    .filter((node) => node.kind === "event");
}

export function getMasterDataNodes(nodes: DocumentFlowNode[]): DocumentFlowNode[] {
  return nodes
    .map(normalizeDocumentFlowNode)
    .filter((node) => node.kind === "product" || node.kind === "location");
}

export function getEventEdges(
  nodes: DocumentFlowNode[],
  edges: DocumentFlowEdge[]
): DocumentFlowEdge[] {
  const eventIds = new Set(getEventNodes(nodes).map((node) => node.id));
  return edges.filter((edge) => eventIds.has(edge.source) && eventIds.has(edge.target));
}

/** Chain events in order when diagram edges only connect via master-data nodes. */
export function getEventEdgesForLayout(
  nodes: DocumentFlowNode[],
  edges: DocumentFlowEdge[]
): DocumentFlowEdge[] {
  const eventEdges = getEventEdges(nodes, edges);
  if (eventEdges.length > 0) {
    return eventEdges;
  }

  const events = [...getEventNodes(nodes)].sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999)
  );

  return events.slice(1).map((event, index) => ({
    id: `layout-edge-${events[index].id}-${event.id}`,
    source: events[index].id,
    target: event.id,
    label: "flow",
  }));
}

export function layoutEventNodes(
  allNodes: DocumentFlowNode[],
  edges: DocumentFlowEdge[],
  layoutFn: (nodes: DocumentFlowNode[], edges: DocumentFlowEdge[]) => DocumentFlowNode[]
): DocumentFlowNode[] {
  const eventNodes = getEventNodes(allNodes);
  if (!eventNodes.length) {
    return allNodes;
  }

  const eventEdges = getEventEdgesForLayout(allNodes, edges);
  const layouted = layoutFn(
    eventNodes.map((node) => ({ ...node, position: { x: 0, y: 0 } })),
    eventEdges
  );
  const positionById = new Map(layouted.map((node) => [node.id, node.position]));

  return allNodes.map((node) => {
    const normalized = normalizeDocumentFlowNode(node);
    if (normalized.kind !== "event") {
      return normalized;
    }
    return {
      ...normalized,
      position: positionById.get(node.id) ?? normalized.position,
    };
  });
}
