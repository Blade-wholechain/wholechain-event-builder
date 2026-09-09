import dagre from "@dagrejs/dagre";
import type { DocumentFlowEdge, DocumentFlowNode } from "./types";

export const DOCUMENT_FLOW_NODE_WIDTH = 380;

const HEADER_HEIGHT = 56;
const FOOTER_HEIGHT = 48;
const FIELD_ROW_HEIGHT = 34;

export function estimateEventNodeHeight(node: DocumentFlowNode): number {
  const fieldCount = Math.max(node.fields.length, 1);
  return Math.min(420, HEADER_HEIGHT + fieldCount * FIELD_ROW_HEIGHT + FOOTER_HEIGHT);
}

export function layoutDocumentFlow(
  nodes: DocumentFlowNode[],
  edges: DocumentFlowEdge[],
  direction: "LR" | "TB" = "LR"
): DocumentFlowNode[] {
  if (!nodes.length) {
    return nodes;
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, nodesep: 80, ranksep: 120 });

  for (const node of nodes) {
    const height = estimateEventNodeHeight(node);
    graph.setNode(node.id, { width: DOCUMENT_FLOW_NODE_WIDTH, height });
  }

  for (const edge of edges) {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
      graph.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(graph);

  return nodes.map((node) => {
    const layoutNode = graph.node(node.id);
    if (!layoutNode) {
      return node;
    }
    const height = estimateEventNodeHeight(node);
    return {
      ...node,
      position: {
        x: layoutNode.x - DOCUMENT_FLOW_NODE_WIDTH / 2,
        y: layoutNode.y - height / 2,
      },
    };
  });
}
