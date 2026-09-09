import { normalizeLocationsCreatePayload } from "./location-payload";
import { normalizeEventsPayload } from "./event-payload";
import type {
  IntegrationSubmitResult,
  InventoryLot,
  InventoryProduct,
  InventoryQuery,
  InventoryRecord,
  InventoryResponse,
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

    const nested = asRecord(record[key]);
    if (nested) {
      for (const innerKey of ["Items", "items", "results", "data", "Locations", "locations"]) {
        if (Array.isArray(nested[innerKey])) {
          return nested[innerKey] as unknown[];
        }
      }
    }
  }

  return [];
}

function extractLocationRecordId(record: Record<string, unknown>): string | undefined {
  const details = asRecord(record.Details ?? record.details);
  return (
    pickString(record, "Id", "id", "ID", "LocationId", "locationId") ??
    pickString(details ?? {}, "Id", "id", "ID", "LocationId", "locationId") ??
    pickString(record, "ExternalIdentifier", "externalIdentifier") ??
    pickString(details ?? {}, "ExternalIdentifier", "externalIdentifier") ??
    pickString(details ?? {}, "Gln", "gln", "GLN")
  );
}

function itemsLookEquivalent(a: unknown, b: unknown): boolean {
  const recordA = asRecord(a);
  const recordB = asRecord(b);
  if (!recordA || !recordB) {
    return recordsLookIdentical(a, b);
  }

  const idA = extractLocationRecordId(recordA);
  const idB = extractLocationRecordId(recordB);
  if (idA && idB && idA.toLowerCase() === idB.toLowerCase()) {
    return true;
  }

  return recordsLookIdentical(a, b);
}

function appendUniqueItems(allItems: unknown[], batch: unknown[]): number {
  let added = 0;
  for (const item of batch) {
    const duplicate = allItems.some((existing) => itemsLookEquivalent(item, existing));
    if (!duplicate) {
      allItems.push(item);
      added += 1;
    }
  }
  return added;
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

  let id = extractLocationRecordId(record);
  if (!id) {
    const name =
      pickString(details ?? {}, "Name", "name") ?? pickString(record, "Name", "name");
    const tradePartner = pickTradePartnerName(record, details);
    if (name) {
      id = tradePartner ? `${tradePartner} — ${name}` : name;
    }
  }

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

function pickNumber(record: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
}

function extractReportedTotal(record: Record<string, unknown>): number | undefined {
  return pickNumber(
    record,
    "TotalCount",
    "totalCount",
    "TotalRecords",
    "totalRecords",
    "Total",
    "total",
    "Count",
    "count"
  );
}

function recordsLookIdentical(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export interface IntegrationCollectionMeta {
  rawFromApi: number;
  droppedDuringNormalize: number;
  duplicatesSkipped: number;
  pagesFetched: number;
  reportedTotal?: number;
}

async function fetchIntegrationCollection(
  config: WholechainConfig,
  path: string,
  arrayKeys: string[]
): Promise<{ items: unknown[]; meta: IntegrationCollectionMeta }> {
  const pageSize = 250;
  const allItems: unknown[] = [];
  let pagesFetched = 0;
  let duplicatesSkipped = 0;
  let reportedTotal: number | undefined;
  let usedPagination = true;

  for (let pageNumber = 1; pageNumber <= 500; pageNumber += 1) {
    let data: unknown;

    try {
      const query = usedPagination
        ? `?PageNumber=${pageNumber}&PageSize=${pageSize}`
        : "";
      data = await integrationGet(config, `${path}${query}`);
    } catch {
      if (pageNumber === 1 && usedPagination) {
        usedPagination = false;
        pageNumber = 0;
        continue;
      }
      break;
    }

    pagesFetched += 1;
    const record = asRecord(data);
    if (record) {
      reportedTotal = extractReportedTotal(record) ?? reportedTotal;
    }

    const batch = extractArray(data, arrayKeys);
    if (!batch.length) {
      break;
    }

    const before = allItems.length;
    const added = appendUniqueItems(allItems, batch);
    duplicatesSkipped += batch.length - added;

    if (added === 0) {
      break;
    }

    if (!usedPagination || batch.length < pageSize) {
      break;
    }
    if (reportedTotal !== undefined && allItems.length >= reportedTotal) {
      break;
    }

    if (pageNumber > 1 && allItems.length === before) {
      break;
    }
  }

  if (!allItems.length) {
    const data = await integrationGet(config, path);
    const record = asRecord(data);
    if (record) {
      reportedTotal = extractReportedTotal(record) ?? reportedTotal;
    }
    allItems.push(...extractArray(data, arrayKeys));
    pagesFetched = 1;
  }

  return {
    items: allItems,
    meta: {
      rawFromApi: allItems.length,
      droppedDuringNormalize: 0,
      duplicatesSkipped,
      pagesFetched: pagesFetched || 1,
      reportedTotal,
    },
  };
}

function dedupeLocationsById(locations: LocationSummary[]): LocationSummary[] {
  const seen = new Set<string>();
  return locations.filter((location) => {
    const key = location.id.trim().toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export async function getProducts(
  config: WholechainConfig
): Promise<{ products: ProductSummary[]; count: number; meta: IntegrationCollectionMeta }> {
  const { items: raw, meta } = await fetchIntegrationCollection(config, "Products", [
    "Products",
    "products",
    "results",
    "data",
  ]);
  const products = raw
    .map(normalizeProduct)
    .filter((product): product is ProductSummary => product !== null);

  return {
    products,
    count: products.length,
    meta: {
      ...meta,
      droppedDuringNormalize: raw.length - products.length,
    },
  };
}

export async function getLocations(
  config: WholechainConfig
): Promise<{ locations: LocationSummary[]; count: number; meta: IntegrationCollectionMeta }> {
  const { items: raw, meta } = await fetchIntegrationCollection(config, "Locations", [
    "Locations",
    "locations",
    "data",
    "results",
  ]);
  const parsed = raw
    .map(normalizeLocation)
    .filter((location): location is LocationSummary => location !== null);
  const locations = dedupeLocationsById(parsed);

  return {
    locations,
    count: locations.length,
    meta: {
      ...meta,
      droppedDuringNormalize: raw.length - parsed.length,
      duplicatesSkipped: meta.duplicatesSkipped + (parsed.length - locations.length),
    },
  };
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

function normalizeInventoryRecord(raw: unknown): InventoryRecord | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }
  const locationId = pickString(record, "locationId", "LocationId", "location_id");
  if (!locationId) {
    return null;
  }
  const quantityRaw = record.quantityAvailable ?? record.QuantityAvailable ?? record.quantity_available;
  const quantityAvailable =
    typeof quantityRaw === "number"
      ? quantityRaw
      : typeof quantityRaw === "string" && quantityRaw.trim()
        ? Number(quantityRaw)
        : NaN;
  if (!Number.isFinite(quantityAvailable)) {
    return null;
  }
  return {
    locationId,
    locationName:
      pickString(record, "locationName", "LocationName", "location_name") ?? locationId,
    quantityAvailable,
    eventDate:
      pickString(record, "eventDate", "EventDate", "event_date") ?? "",
  };
}

function normalizeInventoryLot(raw: unknown): InventoryLot | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }
  const lotSerial = pickString(record, "lotSerial", "LotSerial", "lot_serial");
  if (!lotSerial) {
    return null;
  }
  const inventoryRaw = record.inventory ?? record.Inventory;
  const inventoryList = Array.isArray(inventoryRaw) ? inventoryRaw : [];
  return {
    lotSerial,
    inventory: inventoryList
      .map(normalizeInventoryRecord)
      .filter((item): item is InventoryRecord => item !== null),
  };
}

function normalizeInventoryProduct(raw: unknown): InventoryProduct | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }
  const productId = pickString(record, "productId", "ProductId", "product_id");
  if (!productId) {
    return null;
  }
  const lotsRaw = record.lots ?? record.Lots;
  const lotsList = Array.isArray(lotsRaw) ? lotsRaw : [];
  return {
    productId,
    productName: pickString(record, "productName", "ProductName", "product_name") ?? productId,
    lots: lotsList
      .map(normalizeInventoryLot)
      .filter((lot): lot is InventoryLot => lot !== null),
  };
}

function appendIdParams(params: URLSearchParams, key: string, ids: string[]): void {
  for (const id of ids) {
    const trimmed = id.trim();
    if (trimmed) {
      params.append(key, trimmed);
    }
  }
}

/**
 * GET /Integration/Inventory
 * At least one of productIds or locationIds is required.
 */
export async function getInventory(
  config: WholechainConfig,
  query: InventoryQuery
): Promise<InventoryResponse> {
  const productIds = (query.productIds ?? []).map((id) => id.trim()).filter(Boolean);
  const locationIds = (query.locationIds ?? []).map((id) => id.trim()).filter(Boolean);

  if (!productIds.length && !locationIds.length) {
    throw new Error("At least one of productIds or locationIds is required.");
  }

  const apiKey = requireApiKey(config);
  const params = new URLSearchParams();
  appendIdParams(params, "ProductIds", productIds);
  appendIdParams(params, "LocationIds", locationIds);

  const path = `Inventory?${params.toString()}`;
  const response = await fetch(integrationUrl(config.environment, path), {
    method: "GET",
    headers: integrationHeaders(apiKey, "GET"),
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`Wholechain GET /Integration/Inventory failed (${response.status}): ${bodyText}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    throw new Error("Wholechain GET /Integration/Inventory returned non-JSON response.");
  }

  const root = asRecord(parsed);
  const productsRaw = root?.products ?? root?.Products;
  const productsList = Array.isArray(productsRaw) ? productsRaw : [];

  return {
    products: productsList
      .map(normalizeInventoryProduct)
      .filter((product): product is InventoryProduct => product !== null),
  };
}

/**
 * From an inventory timeline, pick the record whose eventDate is the latest
 * that is still less than or equal to asOf (ISO datetime). Used when validating
 * events against available quantity at the event's EventTime.
 */
export function pickInventoryAsOf(
  records: InventoryRecord[],
  asOf: string
): InventoryRecord | null {
  const asOfMs = Date.parse(asOf);
  if (!Number.isFinite(asOfMs) || !records.length) {
    return null;
  }

  let best: InventoryRecord | null = null;
  let bestMs = -Infinity;
  for (const record of records) {
    const ms = Date.parse(record.eventDate);
    if (!Number.isFinite(ms) || ms > asOfMs) {
      continue;
    }
    if (ms >= bestMs) {
      best = record;
      bestMs = ms;
    }
  }
  return best;
}

/** Compact inventory view for Claude: current qty per lot/location plus short timeline. */
export function summarizeInventoryForClaude(
  response: InventoryResponse,
  asOf?: string
): unknown {
  return {
    products: response.products.map((product) => ({
      productId: product.productId,
      productName: product.productName,
      lots: product.lots.map((lot) => {
        const byLocation = new Map<string, InventoryRecord[]>();
        for (const record of lot.inventory) {
          const list = byLocation.get(record.locationId) ?? [];
          list.push(record);
          byLocation.set(record.locationId, list);
        }

        return {
          lotSerial: lot.lotSerial,
          locations: [...byLocation.entries()].map(([locationId, records]) => {
            const sorted = [...records].sort(
              (a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate)
            );
            const asOfRecord = asOf ? pickInventoryAsOf(sorted, asOf) : null;
            const latest = sorted[sorted.length - 1] ?? null;
            return {
              locationId,
              locationName: latest?.locationName ?? locationId,
              quantityAsOfEventTime: asOfRecord?.quantityAvailable ?? null,
              quantityLatest: latest?.quantityAvailable ?? null,
              asOfEventDate: asOfRecord?.eventDate ?? null,
              latestEventDate: latest?.eventDate ?? null,
              timeline: sorted.map((r) => ({
                eventDate: r.eventDate,
                quantityAvailable: r.quantityAvailable,
              })),
            };
          }),
        };
      }),
    })),
  };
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
  const normalized = normalizeEventsPayload(events);
  return integrationPost(config, "Events", { Events: normalized });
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
