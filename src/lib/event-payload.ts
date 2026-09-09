/** Alternate keys Claude or confirmation tables may use for PO / invoice on events. */
const PURCHASE_ORDER_ALIASES = [
  "PurchaseOrder",
  "purchaseOrder",
  "purchase_order",
  "PO",
  "po",
  "poNumber",
  "PoNumber",
  "PONumber",
  "po_number",
] as const;

const INVOICE_ALIASES = [
  "InvoiceNumber",
  "invoiceNumber",
  "invoice_number",
  "Invoice",
  "invoice",
] as const;

function pickString(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function deleteAliases(record: Record<string, unknown>, keys: readonly string[]): void {
  for (const key of keys) {
    if (key !== "PurchaseOrder" && key !== "InvoiceNumber") {
      delete record[key];
    }
  }
}

/**
 * Normalize event payloads before POST Integration/Events.
 * Maps common PO / invoice key variants to Wholechain API field names.
 */
export function normalizeEventPayload(event: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...event };

  const purchaseOrder = pickString(next, PURCHASE_ORDER_ALIASES);
  if (purchaseOrder) {
    next.PurchaseOrder = purchaseOrder;
  }
  deleteAliases(next, PURCHASE_ORDER_ALIASES);

  const invoiceNumber = pickString(next, INVOICE_ALIASES);
  if (invoiceNumber) {
    next.InvoiceNumber = invoiceNumber;
  }
  deleteAliases(next, INVOICE_ALIASES);

  return next;
}

export function normalizeEventsPayload(events: Record<string, unknown>[]): Record<string, unknown>[] {
  return events.map(normalizeEventPayload);
}

/** Map confirmation-table field keys to Integration/Events JSON keys. */
export function mapConfirmationFieldToEventPayload(
  key: string,
  value: string
): { key: string; value: unknown } | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const aliasMap: Record<string, string> = {
    purchaseOrder: "PurchaseOrder",
    purchase_order: "PurchaseOrder",
    PO: "PurchaseOrder",
    po: "PurchaseOrder",
    poNumber: "PurchaseOrder",
    invoiceNumber: "InvoiceNumber",
    invoice_number: "InvoiceNumber",
    eventType: "$type",
    type: "$type",
  };

  const mappedKey = aliasMap[key] ?? key;
  return { key: mappedKey, value: trimmed };
}
