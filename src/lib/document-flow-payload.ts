import type { ConfirmationFieldProposal, DocumentFlowEdge, DocumentFlowNode } from "./types";
import { mapConfirmationFieldToEventPayload, normalizeEventPayload } from "./event-payload";

function fieldsToMap(fields: ConfirmationFieldProposal[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const field of fields) {
    if (field.value.trim()) {
      map[field.key] = field.value.trim();
    }
  }
  return map;
}

function parseFieldValue(value: string): unknown {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function buildProductPayload(fields: ConfirmationFieldProposal[]): Record<string, unknown> {
  const f = fieldsToMap(fields);
  const details: Record<string, unknown> = {
    Name: f.name ?? f.Name,
    SimpleUnitOfMeasurement: f.simpleUnitOfMeasurement ?? f.SimpleUnitOfMeasurement,
    SharingPolicy: f.sharingPolicy ?? f.SharingPolicy ?? "Open",
    ProductIdentifierType: f.productIdentifierType ?? f.ProductIdentifierType ?? "Lot",
  };

  if (f.gtin ?? f.GTIN) {
    details.Gtin = f.gtin ?? f.GTIN;
  }
  if (f.plu ?? f.PLU) {
    details.Plu = f.plu ?? f.PLU;
  }
  if (f.unitQuantity ?? f.UnitQuantity) {
    details.UnitQuantity = f.unitQuantity ?? f.UnitQuantity;
  }

  return {
    Id: f.id ?? f.Id,
    Details: details,
  };
}

export function buildLocationPayload(fields: ConfirmationFieldProposal[]): Record<string, unknown> {
  const f = fieldsToMap(fields);
  const address: Record<string, unknown> = {
    AddressLine1: f.addressLine1 ?? f.AddressLine1,
    City: f.city ?? f.City,
    Country: f.country ?? f.Country,
  };

  if (f.state ?? f.State) {
    address.State = f.state ?? f.State;
  }
  if (f.postalCode ?? f.PostalCode) {
    address.PostalCode = f.postalCode ?? f.PostalCode;
  }
  if (f.gln ?? f.GLN) {
    address.Gln = f.gln ?? f.GLN;
  }

  return {
    id: f.id ?? f.Id,
    Details: {
      Name: f.name ?? f.Name,
      TradePartner: {
        Id: f.tradePartnerId ?? f.TradePartnerId,
        Name: f.tradePartnerName ?? f.TradePartnerName,
        ConnectionType: f.connectionType ?? f.ConnectionType,
      },
      Address: address,
    },
  };
}

export function buildEventPayload(node: DocumentFlowNode): Record<string, unknown> {
  const event: Record<string, unknown> = {};

  for (const field of node.fields) {
    if (!field.value.trim()) {
      continue;
    }
    const mapped = mapConfirmationFieldToEventPayload(field.key, field.value);
    if (mapped) {
      event[mapped.key] = parseFieldValue(String(mapped.value));
    } else {
      event[field.key] = parseFieldValue(field.value);
    }
  }

  if (node.eventType) {
    event.$type = node.eventType;
  }

  if (node.wholechainEventId && !event.Id) {
    event.Id = node.wholechainEventId;
  }

  const idField = node.fields.find((field) => field.key === "Id" || field.key === "id");
  if (idField?.value.trim()) {
    event.Id = idField.value.trim();
  }

  return normalizeEventPayload(event);
}

export function topologicalSortNodes(
  nodes: DocumentFlowNode[],
  edges: { source: string; target: string }[]
): DocumentFlowNode[] {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    inDegree.set(node.id, 0);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      continue;
    }
    adjacency.get(edge.source)?.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue = nodes
    .filter((node) => (inDegree.get(node.id) ?? 0) === 0)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  const sorted: DocumentFlowNode[] = [];
  while (queue.length) {
    const current = queue.shift();
    if (!current) {
      break;
    }
    sorted.push(current);
    for (const targetId of adjacency.get(current.id) ?? []) {
      const nextDegree = (inDegree.get(targetId) ?? 0) - 1;
      inDegree.set(targetId, nextDegree);
      if (nextDegree === 0) {
        const target = nodeMap.get(targetId);
        if (target) {
          queue.push(target);
          queue.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
        }
      }
    }
  }

  if (sorted.length < nodes.length) {
    const seen = new Set(sorted.map((node) => node.id));
    const remainder = nodes
      .filter((node) => !seen.has(node.id))
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    return [...sorted, ...remainder];
  }

  return sorted;
}

export function getSubmitOrder(nodes: DocumentFlowNode[], edges: DocumentFlowEdge[]): DocumentFlowNode[] {
  const masterData = nodes
    .filter((node) => node.kind === "product" || node.kind === "location")
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const events = topologicalSortNodes(
    nodes.filter((node) => node.kind === "event"),
    edges
  );
  return [...masterData, ...events];
}
