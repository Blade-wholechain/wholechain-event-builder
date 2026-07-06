import { normalizeLocationsCreatePayload } from "./location-payload";
import type {
  IntegrationSubmitResult,
  LocationSummary,
  ProductSummary,
  WholechainConfig,
  WholechainEnvironment,
} from "./types";
import { WHOLECHAIN_CONNECT_BASE, WHOLECHAIN_INTEGRATION_BASE } from "./types";

function integrationUrl(environment: WholechainEnvironment, path: string): string {
  return `${WHOLECHAIN_INTEGRATION_BASE[environment]}/${path}`;
}

function connectUrl(environment: WholechainEnvironment, path: string): string {
  return `${WHOLECHAIN_CONNECT_BASE[environment]}/${path}`;
}

export interface EventDetailsQuery {
  lotSerial?: string;
  purchaseOrder?: string;
  performTraceback?: boolean;
  pageNumber?: number;
  pageSize?: number;
  sortBy?: string;
}

function requireApiKey(config: WholechainConfig): string {
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error("Wholechain API key (X-API-KEY) is required.");
  }
  return apiKey;
}

function integrationHeaders(
  apiKey: string,
  method: "GET" | "POST" | "DELETE"
): HeadersInit {
  if (method === "GET" || method === "DELETE") {
    return {
      accept: "text/plain",
      "X-API-KEY": apiKey,
    };
  }

  return {
    accept: "*/*",
    "Content-Type": "application/json",
    "X-API-KEY": apiKey,
  };
}

async function integrationGet(config: WholechainConfig, path: string): Promise<unknown> {
  const apiKey = requireApiKey(config);
  const response = await fetch(integrationUrl(config.environment, path), {
    method: "GET",
    headers: integrationHeaders(apiKey, "GET"),
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`Wholechain GET /${path} failed (${response.status}): ${bodyText}`);
  }

  try {
    return JSON.parse(bodyText);
  } catch {
    throw new Error(`Wholechain GET /${path} returned non-JSON response.`);
  }
}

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

function extractArray(data: unknown, keys: string[]): unknown[] {
  if (Array.isArray(data)) {
    return data;
  }

  const record = asRecord(data);
  if (!record) {
    return [];
  }

  for (const key of keys) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return [];
}

function normalizeProduct(item: unknown): ProductSummary | null {
  const record = asRecord(item);
  if (!record) {
    return null;
  }

  const details = asRecord(record.Details ?? record.details);
  const id =
    pickString(record, "Id", "id", "ID") ??
    pickString(details ?? {}, "Id", "id", "ID");

  if (!id) {
    return null;
  }

  return {
    id,
    name:
      pickString(details ?? {}, "Name", "name") ??
      pickString(record, "Name", "name", "externalIdentifier", "ExternalIdentifier") ??
      id,
    externalIdentifier: pickString(record, "ExternalIdentifier", "externalIdentifier"),
    gtin: pickString(details ?? {}, "Gtin", "gtin", "GTIN"),
    description: pickString(details ?? {}, "Description", "description"),
    simpleUnitOfMeasurement: pickString(
      details ?? {},
      "SimpleUnitOfMeasurement",
      "simpleUnitOfMeasurement"
    ),
  };
}

function pickTradePartnerName(
  record: Record<string, unknown>,
  details: Record<string, unknown> | null
): string | undefined {
  const candidates = [
    details?.TradePartner,
    details?.tradePartner,
    record.TradePartner,
    record.tradePartner,
  ];

  for (const candidate of candidates) {
    const obj = asRecord(candidate);
    if (!obj) {
      continue;
    }

    const direct = pickString(obj, "Name", "name");
    if (direct) {
      return direct;
    }

    const nested = asRecord(obj.Details ?? obj.details);
    if (nested) {
      const nestedName = pickString(nested, "Name", "name");
      if (nestedName) {
        return nestedName;
      }
    }
  }

  return undefined;
}

function normalizeLocation(item: unknown): LocationSummary | null {
  const record = asRecord(item);
  if (!record) {
    return null;
  }

  const details = asRecord(record.Details ?? record.details);
  const addressRecord = asRecord(details?.Address ?? details?.address);

  const id =
    pickString(record, "Id", "id", "ID") ??
    pickString(details ?? {}, "Id", "id", "ID");

  if (!id) {
    return null;
  }

  const displayAddress =
    pickString(addressRecord ?? {}, "DisplayAddress", "displayAddress") ??
    ([
      pickString(
        addressRecord ?? {},
        "StreetAddress1",
        "streetAddress1",
        "AddressLine1",
        "addressLine1"
      ),
      pickString(addressRecord ?? {}, "City", "city"),
      pickString(addressRecord ?? {}, "State", "state"),
      pickString(addressRecord ?? {}, "Country", "country"),
    ]
      .filter(Boolean)
      .join(", ") || undefined);

  return {
    id,
    name:
      pickString(details ?? {}, "Name", "name") ??
      pickString(record, "Name", "name") ??
      id,
    externalIdentifier: pickString(record, "ExternalIdentifier", "externalIdentifier"),
    tradePartnerName: pickTradePartnerName(record, details),
    tradePartnerId: (() => {
      const tradePartner = asRecord(
        details?.TradePartner ?? details?.tradePartner ?? record.TradePartner ?? record.tradePartner
      );
      return tradePartner ? pickString(tradePartner, "Id", "id") : undefined;
    })(),
    gln: pickString(details ?? {}, "Gln", "gln", "GLN"),
    address: addressRecord
      ? {
          city: pickString(addressRecord, "City", "city"),
          state: pickString(addressRecord, "State", "state"),
          country: pickString(addressRecord, "Country", "country"),
          displayAddress,
        }
      : displayAddress
        ? { displayAddress }
        : undefined,
  };
}

export async function getProducts(
  config: WholechainConfig
): Promise<{ products: ProductSummary[]; count: number }> {
  const data = await integrationGet(config, "Products");
  const raw = extractArray(data, ["Products", "products", "results", "data"]);
  const products = raw
    .map(normalizeProduct)
    .filter((product): product is ProductSummary => product !== null);

  return { products, count: products.length };
}

export async function getLocations(
  config: WholechainConfig
): Promise<{ locations: LocationSummary[]; count: number }> {
  const data = await integrationGet(config, "Locations");
  const raw = extractArray(data, ["Locations", "locations", "data", "results"]);
  const locations = raw
    .map(normalizeLocation)
    .filter((location): location is LocationSummary => location !== null);

  return { locations, count: locations.length };
}

export async function getEventDetails(
  config: WholechainConfig,
  query: EventDetailsQuery
): Promise<{ data: unknown }> {
  const lotSerial = query.lotSerial?.trim();
  const purchaseOrder = query.purchaseOrder?.trim();

  if (!lotSerial && !purchaseOrder) {
    throw new Error("At least one of lotSerial or purchaseOrder is required.");
  }

  const apiKey = requireApiKey(config);
  const params = new URLSearchParams();

  if (lotSerial) {
    params.set("LotSerial", lotSerial);
  }
  if (purchaseOrder) {
    params.set("PurchaseOrder", purchaseOrder);
  }
  if (query.performTraceback !== false) {
    params.set("PerformTraceback", "true");
  }
  if (query.pageNumber !== undefined) {
    params.set("PageNumber", String(query.pageNumber));
  }
  if (query.pageSize !== undefined) {
    params.set("PageSize", String(query.pageSize));
  }
  if (query.sortBy?.trim()) {
    params.set("SortBy", query.sortBy.trim());
  }

  const url = `${connectUrl(config.environment, "epcis/Events/details")}?${params.toString()}`;
  const response = await fetch(url, {
    method: "GET",
    headers: integrationHeaders(apiKey, "GET"),
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`Wholechain GET /epcis/Events/details failed (${response.status}): ${bodyText}`);
  }

  try {
    return { data: JSON.parse(bodyText) };
  } catch {
    return { data: bodyText };
  }
}

async function integrationPost(
  config: WholechainConfig,
  path: string,
  body: Record<string, unknown>
): Promise<IntegrationSubmitResult> {
  const apiKey = requireApiKey(config);
  const response = await fetch(integrationUrl(config.environment, path), {
    method: "POST",
    headers: integrationHeaders(apiKey, "POST"),
    body: JSON.stringify(body),
  });

  const bodyText = await response.text();
  let json: unknown | null = null;
  try {
    json = JSON.parse(bodyText);
  } catch {
    // leave null
  }

  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    bodyText,
    json,
  };
}

export async function createProducts(
  config: WholechainConfig,
  products: Record<string, unknown>[]
): Promise<IntegrationSubmitResult> {
  if (!products.length) {
    throw new Error("At least one product is required.");
  }
  return integrationPost(config, "Products", { Products: products });
}

export async function createLocations(
  config: WholechainConfig,
  locations: Record<string, unknown>[]
): Promise<IntegrationSubmitResult> {
  if (!locations.length) {
    throw new Error("At least one location is required.");
  }
  return integrationPost(config, "Locations", {
    Locations: normalizeLocationsCreatePayload(locations),
  });
}

export async function submitEvents(
  config: WholechainConfig,
  events: Record<string, unknown>[]
): Promise<IntegrationSubmitResult> {
  if (!events.length) {
    throw new Error("At least one event is required.");
  }
  return integrationPost(config, "Events", { Events: events });
}

export async function deleteEvent(
  config: WholechainConfig,
  eventId: string
): Promise<IntegrationSubmitResult> {
  const id = eventId.trim();
  if (!id) {
    throw new Error("Event ID is required.");
  }

  const apiKey = requireApiKey(config);
  const response = await fetch(integrationUrl(config.environment, `Events/${encodeURIComponent(id)}`), {
    method: "DELETE",
    headers: integrationHeaders(apiKey, "DELETE"),
  });

  const bodyText = await response.text();
  let json: unknown | null = null;
  try {
    json = JSON.parse(bodyText);
  } catch {
    // leave null
  }

  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    bodyText,
    json,
  };
}

export function summarizeProductsForClaude(products: ProductSummary[]): unknown[] {
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    externalIdentifier: p.externalIdentifier,
    gtin: p.gtin,
    description: p.description,
    simpleUnitOfMeasurement: p.simpleUnitOfMeasurement,
  }));
}

export function summarizeLocationsForClaude(locations: LocationSummary[]): unknown[] {
  return locations.map((l) => ({
    id: l.id,
    name: l.name,
    externalIdentifier: l.externalIdentifier,
    tradePartnerName: l.tradePartnerName,
    tradePartnerId: l.tradePartnerId,
    gln: l.gln,
    address: l.address,
  }));
}
