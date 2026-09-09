import { v4 as uuidv4 } from "uuid";
import type { DocumentFlow, DocumentFlowEdge, DocumentFlowNode } from "./types";
import { DOCUMENT_FLOWS_STORAGE_KEY, MAX_DOCUMENT_FLOWS } from "./types";
import { normalizeDocumentFlowNode } from "./document-flow-utils";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Failed to write localStorage key "${key}":`, error);
  }
}

export function loadDocumentFlows(): DocumentFlow[] {
  return readJson<DocumentFlow[]>(DOCUMENT_FLOWS_STORAGE_KEY, []);
}

export function saveDocumentFlows(flows: DocumentFlow[]): void {
  const trimmed = flows
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_DOCUMENT_FLOWS);
  writeJson(DOCUMENT_FLOWS_STORAGE_KEY, trimmed);
}

export function getDocumentFlowById(id: string): DocumentFlow | undefined {
  return loadDocumentFlows().find((flow) => flow.id === id);
}

export function saveDocumentFlow(flow: DocumentFlow): DocumentFlow {
  const flows = loadDocumentFlows();
  const index = flows.findIndex((item) => item.id === flow.id);
  const next = { ...flow, updatedAt: Date.now() };

  if (index >= 0) {
    flows[index] = next;
  } else {
    flows.unshift(next);
  }

  saveDocumentFlows(flows);
  return next;
}

export function deleteDocumentFlow(id: string): void {
  saveDocumentFlows(loadDocumentFlows().filter((flow) => flow.id !== id));
}

export function createEmptyDocumentFlow(name = "Untitled flow"): DocumentFlow {
  const now = Date.now();
  return {
    id: uuidv4(),
    name,
    documentNames: [],
    nodes: [],
    edges: [],
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}

export function computeDocumentFlowStatus(
  nodes: DocumentFlowNode[]
): DocumentFlow["status"] {
  if (!nodes.length) {
    return "draft";
  }
  const submittedCount = nodes.filter((node) => node.submitted).length;
  if (submittedCount === 0) {
    return "draft";
  }
  if (submittedCount === nodes.length) {
    return "submitted";
  }
  return "partially_submitted";
}

export function documentFlowNodeToProposal(node: DocumentFlowNode): {
  id: string;
  title: string;
  kind: DocumentFlowNode["kind"];
  eventType?: DocumentFlowNode["eventType"];
  order?: number;
  fields: DocumentFlowNode["fields"];
} {
  return {
    id: node.id,
    title: node.title,
    kind: node.kind,
    eventType: node.eventType,
    order: node.order,
    fields: node.fields,
  };
}

/** Restore event IDs and allow resubmit when reopening a saved flow. */
export function hydrateDocumentFlowForEdit(flow: DocumentFlow): DocumentFlow {
  const nodes = flow.nodes.map((node) => {
    const fields = node.fields.map((field) => {
      if ((field.key === "Id" || field.key === "id") && node.wholechainEventId) {
        return { ...field, value: node.wholechainEventId };
      }
      return field;
    });

    const hasIdField = fields.some(
      (field) => (field.key === "Id" || field.key === "id") && field.value.trim()
    );
    if (node.kind === "event" && node.wholechainEventId && !hasIdField) {
      fields.unshift({
        key: "Id",
        label: "Event ID",
        value: node.wholechainEventId,
      });
    }

    return {
      ...node,
      fields,
      submitted: false,
      submitError: undefined,
    };
  });

  return {
    ...flow,
    nodes: nodes.map(normalizeDocumentFlowNode),
    status: computeDocumentFlowStatus(nodes),
  };
}

export function mergeDiagramIntoFlow(
  flow: DocumentFlow,
  nodes: DocumentFlowNode[],
  edges: DocumentFlowEdge[],
  documentNames: string[]
): DocumentFlow {
  const existingById = new Map(flow.nodes.map((node) => [node.id, node]));

  const mergedNodes: DocumentFlowNode[] = nodes.map((node, index) => {
    const existing = existingById.get(node.id);
    const normalized = normalizeDocumentFlowNode(node);
    const wholechainEventId =
      existing?.wholechainEventId ??
      normalized.fields.find((field) => field.key === "Id" || field.key === "id")?.value;

    const incomingPosition = normalized.position;
    const fallbackPosition = { x: 0, y: index * 160 };

    return {
      ...normalized,
      position: existing?.position ?? incomingPosition ?? fallbackPosition,
      confirmed: existing?.confirmed ?? normalized.confirmed ?? false,
      submitted: existing?.submitted ?? normalized.submitted ?? false,
      wholechainEventId: existing?.wholechainEventId ?? wholechainEventId,
      submitError: existing?.submitError ?? normalized.submitError,
      fields: existing?.fields ?? normalized.fields,
    };
  });

  return saveDocumentFlow({
    ...flow,
    documentNames,
    nodes: mergedNodes,
    edges,
    status: computeDocumentFlowStatus(mergedNodes),
  });
}
