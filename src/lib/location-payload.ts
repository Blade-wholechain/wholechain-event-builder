/** Wrong keys Claude sometimes emits — always map to AddressLine1. */
const ADDRESS_LINE1_WRONG_KEYS = [
  "line1",
  "Line1",
  "addressline1",
  "addressLine1",
  "streetAddress1",
  "StreetAddress1",
  "street",
  "Street",
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function extractAddressLine1(record: Record<string, unknown>): string | undefined {
  return pickString(record, "AddressLine1", ...ADDRESS_LINE1_WRONG_KEYS);
}

/** Normalize Address object — street must be AddressLine1, never line1. */
export function normalizeAddressPayload(address: Record<string, unknown>): Record<string, unknown> {
  const line1 = extractAddressLine1(address);
  const next: Record<string, unknown> = { ...address };

  for (const key of ADDRESS_LINE1_WRONG_KEYS) {
    delete next[key];
  }

  if (line1) {
    next.AddressLine1 = line1;
  }

  return next;
}

/**
 * Normalize location create payloads before POST Integration/Locations.
 * Fixes common mistakes like Address.line1 instead of Address.AddressLine1.
 */
export function normalizeLocationCreatePayload(
  location: Record<string, unknown>
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...location };
  const details = asRecord(next.Details ?? next.details);

  if (!details) {
    return next;
  }

  const normalizedDetails: Record<string, unknown> = { ...details };
  const address = asRecord(normalizedDetails.Address ?? normalizedDetails.address);

  if (address) {
    normalizedDetails.Address = normalizeAddressPayload(address);
    delete normalizedDetails.address;
  }

  // Sometimes the street is wrongly placed on Details instead of Address
  const misplacedLine1 = extractAddressLine1(normalizedDetails);
  if (misplacedLine1) {
    const existingAddress = asRecord(normalizedDetails.Address) ?? {};
    normalizedDetails.Address = normalizeAddressPayload({
      ...existingAddress,
      AddressLine1: misplacedLine1,
    });
    for (const key of ADDRESS_LINE1_WRONG_KEYS) {
      delete normalizedDetails[key];
    }
  }

  next.Details = normalizedDetails;
  delete next.details;

  return next;
}

export function normalizeLocationsCreatePayload(
  locations: Record<string, unknown>[]
): Record<string, unknown>[] {
  return locations.map(normalizeLocationCreatePayload);
}
