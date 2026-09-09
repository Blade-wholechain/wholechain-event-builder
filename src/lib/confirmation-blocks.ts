import type {
  ConfirmationBlock,
  ConfirmationProposal,
  ConfirmationProposalKind,
} from "./types";

const CONFIRMATION_FENCE = /```wholechain-confirmation\s*([\s\S]*?)```/gi;

export interface ParsedAssistantContent {
  markdown: string;
  confirmations: ConfirmationBlock[];
}

function isFieldProposal(value: unknown): boolean {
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

function normalizeProposalKind(record: Record<string, unknown>): ConfirmationProposalKind | null {
  if (record.kind === "event" || record.kind === "product" || record.kind === "location") {
    return record.kind;
  }
  if (typeof record.eventType === "string" && record.eventType.trim()) {
    return "event";
  }
  return null;
}

function isProposal(value: unknown): value is ConfirmationProposal {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  const kind = normalizeProposalKind(record);
  if (!kind) {
    return false;
  }
  if (kind === "event" && typeof record.eventType !== "string") {
    return false;
  }
  return (
    typeof record.id === "string" &&
    typeof record.title === "string" &&
    (record.stageOrder === undefined || typeof record.stageOrder === "number") &&
    (record.order === undefined || typeof record.order === "number") &&
    Array.isArray(record.fields) &&
    record.fields.every(isFieldProposal)
  );
}

export function getProposalKind(proposal: ConfirmationProposal): ConfirmationProposalKind {
  return proposal.kind ?? (proposal.eventType ? "event" : "product");
}

/** Sort proposals by stageOrder, order, or "Stage N" in title. */
export function sortConfirmationProposals(
  proposals: ConfirmationProposal[]
): ConfirmationProposal[] {
  return [...proposals].sort((a, b) => getProposalOrder(a) - getProposalOrder(b));
}

export function getProposalOrder(proposal: ConfirmationProposal): number {
  if (typeof proposal.stageOrder === "number") {
    return proposal.stageOrder;
  }
  if (typeof proposal.order === "number") {
    return proposal.order;
  }
  const match = proposal.title.match(/stage\s+(\d+)/i);
  return match ? Number.parseInt(match[1], 10) : 999;
}

export function proposalKey(messageId: string, proposalId: string): string {
  return `${messageId}:${proposalId}`;
}

function parseConfirmationJson(raw: string): ConfirmationBlock | null {
  try {
    const parsed = JSON.parse(raw.trim()) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const proposals = (parsed as ConfirmationBlock).proposals;
    if (!Array.isArray(proposals) || !proposals.every(isProposal)) {
      return null;
    }
    return {
      proposals: proposals.map((proposal) => ({
        ...proposal,
        kind: getProposalKind(proposal),
      })),
    };
  } catch {
    return null;
  }
}

export function parseAssistantMessageContent(content: string): ParsedAssistantContent {
  const confirmations: ConfirmationBlock[] = [];
  let markdown = content;

  markdown = markdown.replace(CONFIRMATION_FENCE, (_match, jsonPart: string) => {
    const block = parseConfirmationJson(jsonPart);
    if (block) {
      confirmations.push(block);
      return "";
    }
    return _match;
  });

  return {
    markdown: markdown.replace(/\n{3,}/g, "\n\n").trim(),
    confirmations,
  };
}

function formatProposalFieldLines(proposal: ConfirmationProposal): string {
  const fieldLines = proposal.fields.map((field) => `- ${field.label}: ${field.value}`).join("\n");
  const typeLabel =
    getProposalKind(proposal) === "event"
      ? proposal.eventType
      : getProposalKind(proposal);
  return `[${proposal.title} — ${typeLabel}]\n${fieldLines}`;
}

export function formatConfirmedValuesMessage(proposals: ConfirmationProposal[]): string {
  const sections = proposals.map((proposal) => formatProposalFieldLines(proposal));
  return `[Confirmed values from UI — saved for review. Do not create or submit yet unless I ask.]\n\n${sections.join("\n\n")}`;
}

function formatRemainingNote(remaining: ConfirmationProposal[]): string {
  if (!remaining.length) {
    return "";
  }
  return `\n\nAfter this succeeds, output a new \`wholechain-confirmation\` block with ONLY these remaining items (in order):\n${remaining.map((p) => `- ${p.title} (${getProposalKind(p)})`).join("\n")}`;
}

export function formatProposalSubmitMessage(
  proposal: ConfirmationProposal,
  remaining: ConfirmationProposal[]
): string {
  const kind = getProposalKind(proposal);
  const remainingNote = formatRemainingNote(remaining);

  if (kind === "product") {
    return `[Confirm and create from UI — ${proposal.title}]
Call create_product **now** with these exact field values (one product in the array):
${formatProposalFieldLines(proposal)}
${remainingNote}`;
  }

  if (kind === "location") {
    return `[Confirm and create from UI — ${proposal.title}]
Call create_location **now** with these exact field values (one location in the array):
${formatProposalFieldLines(proposal)}
${remainingNote}`;
  }

  const eventRemainingNote =
    remaining.length > 0
      ? `\n\nAfter submit_events succeeds for this stage, respond with success/failure, then output a new \`wholechain-confirmation\` block containing ONLY these remaining stages:\n${remaining.map((p) => `- ${p.title}`).join("\n")}`
      : "\n\nAfter submit_events succeeds, confirm this was the final stage.";

  return `[Confirm and submit from UI — ${proposal.title}]
Submit **only this stage** now using submit_events with these exact values:
${formatProposalFieldLines(proposal)}
${eventRemainingNote}`;
}

export function formatBulkSubmitMessage(proposals: ConfirmationProposal[]): string {
  const products = proposals.filter((p) => getProposalKind(p) === "product");
  const locations = proposals.filter((p) => getProposalKind(p) === "location");
  const events = proposals.filter((p) => getProposalKind(p) === "event");

  const sections: string[] = [];

  if (products.length) {
    sections.push(
      `**Products** — one batched create_product call:\n${products.map(formatProposalFieldLines).join("\n\n")}`
    );
  }
  if (locations.length) {
    sections.push(
      `**Locations** — one batched create_location call:\n${locations.map(formatProposalFieldLines).join("\n\n")}`
    );
  }
  if (events.length) {
    sections.push(
      `**Events** — submit_events:\n${events.map(formatProposalFieldLines).join("\n\n")}`
    );
  }

  return `[Confirm and submit all remaining items from UI]
Create/submit each group below using the exact values provided. Batch products into one create_product and locations into one create_location.
${sections.join("\n\n")}

After all succeed, confirm each item was posted.`;
}

/** @deprecated Use formatProposalSubmitMessage */
export const formatStageSubmitMessage = formatProposalSubmitMessage;
/** @deprecated Use formatBulkSubmitMessage */
export const formatBulkStageSubmitMessage = formatBulkSubmitMessage;

export const CONFIRMATION_BLOCK_INSTRUCTIONS = `## Interactive confirmation tables (critical — before ANY API write)

Before ANY create_product, create_location, or submit_events call, present proposed field values using fenced \`wholechain-confirmation\` blocks. The app renders these as **editable tables**.

**User flow in the app (you do not receive a message per table):**
1. The user edits each table and clicks **Confirm** — that locks the table locally and unlocks the next (no API call, no chat message).
2. Editing a confirmed table unlocks it and any later tables.
3. When **every** table is confirmed, the user clicks **Submit all to Wholechain** — you then receive one message with all values and must call the APIs.

**Format (one block; multiple proposals — use \`order\` or \`stageOrder\` for sequencing):**

\`\`\`wholechain-confirmation
{
  "proposals": [
    {
      "id": "new-product-1",
      "title": "New product: Roma Tomatoes 25lb",
      "kind": "product",
      "order": 1,
      "fields": [
        { "key": "id", "label": "Product ID", "value": "roma_tomatoes_25lb" },
        { "key": "name", "label": "Name", "value": "Roma Tomatoes 25lb" },
        { "key": "simpleUnitOfMeasurement", "label": "Unit of measure", "value": "Lbr" },
        { "key": "sharingPolicy", "label": "Sharing policy", "value": "Open" },
        { "key": "productIdentifierType", "label": "Product identifier type", "value": "Lot" }
      ]
    },
    {
      "id": "new-location-1",
      "title": "New location: EUSKADI ALAI",
      "kind": "location",
      "order": 2,
      "fields": [
        { "key": "id", "label": "Location ID", "value": "EUSKADI ALAI" },
        { "key": "name", "label": "Location name", "value": "EUSKADI ALAI" },
        { "key": "tradePartnerId", "label": "Trade partner ID", "value": "euskadi_alai_tp" },
        { "key": "tradePartnerName", "label": "Trade partner name", "value": "EUSKADI ALAI" },
        { "key": "connectionType", "label": "Connection type", "value": "SUPPLIER" },
        { "key": "addressLine1", "label": "Address line 1", "value": "EUSKADI ALAI" },
        { "key": "city", "label": "City", "value": "Bilbao" },
        { "key": "country", "label": "Country", "value": "ES" }
      ]
    },
    {
      "id": "stage-1-commission",
      "title": "Stage 1: Commission",
      "kind": "event",
      "eventType": "commission",
      "stageOrder": 3,
      "fields": [
        { "key": "ProductId", "label": "Product ID", "value": "roma_tomatoes_25lb" },
        { "key": "Quantity", "label": "Quantity", "value": "100" },
        { "key": "PurchaseOrder", "label": "Purchase order", "value": "PO-12345" }
      ]
    }
  ]
}
\`\`\`

**Rules:**
- Set \`kind\` to \`"product"\`, \`"location"\`, or \`"event"\` on every proposal.
- For **locations**, always include these **8 required** field keys: \`id\`, \`name\`, \`tradePartnerId\`, \`tradePartnerName\`, \`connectionType\`, \`addressLine1\`, \`city\`, \`country\`. Never omit \`city\`. Use \`addressLine1\` for street (never \`line1\`) — maps to API \`AddressLine1\`.
- Include **every** field you will send to the API.
- When documents or the user specify a **purchase order**, add \`PurchaseOrder\` to every affected event proposal (key \`PurchaseOrder\`) and include the same value in submit_events — never claim a PO is attached without this field in the payload.
- Use \`order\` (or \`stageOrder\` for workflow events) so the user confirms **in sequence** — products/locations before events when creating new master data.
- Do **not** duplicate as markdown tables.
- Do **not** call create_product, create_location, or submit_events until the user sends \`[Confirm and submit all remaining items from UI]\` with all confirmed values.
- When that bulk submit message arrives, batch products into one create_product, locations into one create_location, and call submit_events for events — then report success/failure for each item.`;
