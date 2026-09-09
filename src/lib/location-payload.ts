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

/** Required confirmation-table keys for every new location proposal. */
export const LOCATION_CONFIRMATION_FIELD_KEYS = [
  "id",
  "name",
  "tradePartnerId",
  "tradePartnerName",
  "connectionType",
  "addressLine1",
  "city",
  "country",
] as const;

const REQUIRED_LOCATION_PATHS = [
  "id",
  "Details.Name",
  "Details.TradePartner.Id",
  "Details.TradePartner.Name",
  "Details.TradePartner.ConnectionType",
  "Details.Address.AddressLine1",
  "Details.Address.City",
  "Details.Address.Country",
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

function getNestedString(record: Record<string, unknown>, path: string): string | undefined {
  const parts = path.split(".");
  let current: Record<string, unknown> = record;

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (i === parts.length - 1) {
      return pickString(current, part);
    }
    const next = asRecord(current[part]);
    if (!next) {
      return undefined;
    }
    current = next;
  }

  return undefined;
}

function extractAddressLine1(record: Record<string, unknown>): string | undefined {
  return pickString(record, "AddressLine1", ...ADDRESS_LINE1_WRONG_KEYS);
}

function normalizeTradePartner(tradePartner: Record<string, unknown>): Record<string, unknown> {
  return {
    Id: pickString(tradePartner, "Id", "id"),
    Name: pickString(tradePartner, "Name", "name"),
    ConnectionType: pickString(tradePartner, "ConnectionType", "connectionType"),
  };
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

  const city = pickString(address, "City", "city");
  if (city) {
    next.City = city;
    delete next.city;
  }

  const country = pickString(address, "Country", "country");
  if (country) {
    next.Country = country;
    delete next.country;
  }

  const state = pickString(address, "State", "state");
  if (state) {
    next.State = state;
    delete next.state;
  }

  const postalCode = pickString(address, "PostalCode", "postalCode", "postal_code");
  if (postalCode) {
    next.PostalCode = postalCode;
    delete next.postalCode;
    delete next.postal_code;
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

  const topLevelId = pickString(next, "id", "Id");
  if (topLevelId) {
    next.id = topLevelId;
    delete next.Id;
  }

  const details = asRecord(next.Details ?? next.details);
  if (!details) {
    return next;
  }

  const normalizedDetails: Record<string, unknown> = { ...details };

  const name = pickString(normalizedDetails, "Name", "name");
  if (name) {
    normalizedDetails.Name = name;
    delete normalizedDetails.name;
  }

  const tradePartner = asRecord(
    normalizedDetails.TradePartner ?? normalizedDetails.tradePartner
  );
  if (tradePartner) {
    normalizedDetails.TradePartner = normalizeTradePartner(tradePartner);
    delete normalizedDetails.tradePartner;
  }

  const address = asRecord(normalizedDetails.Address ?? normalizedDetails.address);
  if (address) {
    normalizedDetails.Address = normalizeAddressPayload(address);
    delete normalizedDetails.address;
  }

  // Sometimes address fields are wrongly placed on Details instead of Address
  const misplacedLine1 = extractAddressLine1(normalizedDetails);
  const misplacedCity = pickString(normalizedDetails, "City", "city");
  const misplacedCountry = pickString(normalizedDetails, "Country", "country");

  if (misplacedLine1 || misplacedCity || misplacedCountry) {
    const existingAddress = asRecord(normalizedDetails.Address) ?? {};
    normalizedDetails.Address = normalizeAddressPayload({
      ...existingAddress,
      ...(misplacedLine1 ? { AddressLine1: misplacedLine1 } : {}),
      ...(misplacedCity ? { City: misplacedCity } : {}),
      ...(misplacedCountry ? { Country: misplacedCountry } : {}),
    });
    for (const key of [...ADDRESS_LINE1_WRONG_KEYS, "city", "City", "country", "Country"]) {
      delete normalizedDetails[key];
    }
  }

  next.Details = normalizedDetails;
  delete next.details;

  return next;
}

export function getMissingLocationRequiredFields(location: Record<string, unknown>): string[] {
  const normalized = normalizeLocationCreatePayload(location);
  return REQUIRED_LOCATION_PATHS.filter((path) => !getNestedString(normalized, path));
}

export function assertLocationsCreatePayload(locations: Record<string, unknown>[]): void {
  const issues = locations.flatMap((location, index) => {
    const missing = getMissingLocationRequiredFields(location);
    return missing.map((field) => `Location ${index + 1}: missing ${field}`);
  });

  if (issues.length) {
    throw new Error(
      `Location create payload is missing required fields. Required: id, Details.Name, Details.TradePartner (Id, Name, ConnectionType), Details.Address (AddressLine1, City, Country). Issues: ${issues.join("; ")}`
    );
  }
}

export function normalizeLocationsCreatePayload(
  locations: Record<string, unknown>[]
): Record<string, unknown>[] {
  const normalized = locations.map(normalizeLocationCreatePayload);
  assertLocationsCreatePayload(normalized);
  return normalized;
}
