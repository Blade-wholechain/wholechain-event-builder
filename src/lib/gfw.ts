import type { GfwPortSummary, GfwVesselHomePortResult } from "./types";

const API_BASE = "https://gateway.api.globalfishingwatch.org/v3";
const VESSEL_DATASET = "public-global-vessel-identity:latest";
const PORT_VISITS_DATASET = "public-global-port-visits-events:latest";
const EVENTS_PAGE_LIMIT = 50;
const EVENTS_MAX_PAGES = 20; // safety cap: up to 1000 port-visit events per vessel

interface GfwSelfReportedInfo {
  id?: string;
  imo?: string | number;
  shipname?: string;
  flag?: string;
  callsign?: string;
}

interface GfwRegistryInfo {
  imo?: string | number;
  shipname?: string;
  flag?: string;
  callsign?: string;
}

interface GfwVesselSearchEntry {
  selfReportedInfo?: GfwSelfReportedInfo[];
  registryInfo?: GfwRegistryInfo[];
}

interface GfwAnchorage {
  id?: string;
  name?: string;
  flag?: string;
}

interface GfwPortVisitEvent {
  port_visit?: {
    durationHrs?: number;
    startAnchorage?: GfwAnchorage;
    endAnchorage?: GfwAnchorage;
  };
}

async function gfwFetch<T>(
  token: string,
  path: string,
  params: Record<string, string | number | string[] | undefined>
): Promise<T> {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      value.forEach((v, i) => url.searchParams.append(`${key}[${i}]`, v));
    } else if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Global Fishing Watch API ${res.status}: ${body.slice(0, 300) || res.statusText}`);
  }

  return res.json() as Promise<T>;
}

/** Search the Vessel API by IMO and collect every distinct vessel id GFW has recorded for it. */
async function findVesselIdsForImo(
  token: string,
  imo: string
): Promise<{ vesselIds: string[]; identity: { shipname?: string; flag?: string; callsign?: string } | null }> {
  const data = await gfwFetch<{ entries?: GfwVesselSearchEntry[] }>(token, "/vessels/search", {
    query: imo,
    "datasets[0]": VESSEL_DATASET,
  });

  const entries = data.entries ?? [];
  if (entries.length === 0) return { vesselIds: [], identity: null };

  const vesselIds = new Set<string>();
  let identity: { shipname?: string; flag?: string; callsign?: string } | null = null;

  for (const entry of entries) {
    for (const info of entry.selfReportedInfo ?? []) {
      if (String(info.imo) === String(imo) && info.id) vesselIds.add(info.id);
    }
    for (const info of entry.registryInfo ?? []) {
      if (String(info.imo) === String(imo) && !identity) {
        identity = { shipname: info.shipname, flag: info.flag, callsign: info.callsign };
      }
    }
  }

  // Fall back to every self-reported id in the result set if none matched the
  // IMO exactly (GFW sometimes only stores IMO on the registry side).
  if (vesselIds.size === 0) {
    for (const entry of entries) {
      for (const info of entry.selfReportedInfo ?? []) {
        if (info.id) vesselIds.add(info.id);
      }
    }
  }

  if (!identity && entries[0]?.selfReportedInfo?.[0]) {
    const info = entries[0].selfReportedInfo[0];
    identity = { shipname: info.shipname, flag: info.flag, callsign: info.callsign };
  }

  return { vesselIds: [...vesselIds], identity };
}

/** Pull the full port-visit history for a set of vessel ids. */
async function fetchPortVisits(token: string, vesselIds: string[]): Promise<GfwPortVisitEvent[]> {
  const visits: GfwPortVisitEvent[] = [];
  let offset = 0;

  for (let page = 0; page < EVENTS_MAX_PAGES; page++) {
    const data = await gfwFetch<{ entries?: GfwPortVisitEvent[]; nextOffset?: number }>(
      token,
      "/events",
      {
        "datasets[0]": PORT_VISITS_DATASET,
        vessels: vesselIds,
        limit: EVENTS_PAGE_LIMIT,
        offset,
      }
    );

    const pageEntries = data.entries ?? [];
    visits.push(...pageEntries);

    if (pageEntries.length < EVENTS_PAGE_LIMIT || !data.nextOffset) break;
    offset = data.nextOffset;
  }

  return visits;
}

/** Rank ports by visit count (tiebreak: total dwell hours) to infer a home port. */
function rankPorts(visits: GfwPortVisitEvent[]): GfwPortSummary[] {
  const ports = new Map<string, GfwPortSummary>();

  for (const visit of visits) {
    const anchorage = visit.port_visit?.endAnchorage ?? visit.port_visit?.startAnchorage;
    if (!anchorage?.name) continue;

    const key = anchorage.id ?? anchorage.name;
    const existing = ports.get(key) ?? {
      name: anchorage.name,
      id: anchorage.id,
      flag: anchorage.flag,
      visitCount: 0,
      totalDurationHrs: 0,
    };
    existing.visitCount += 1;
    existing.totalDurationHrs += visit.port_visit?.durationHrs ?? 0;
    ports.set(key, existing);
  }

  return [...ports.values()].sort(
    (a, b) => b.visitCount - a.visitCount || b.totalDurationHrs - a.totalDurationHrs
  );
}

/**
 * GFW has no registered "home port" field on a vessel. This infers one by
 * pulling the vessel's full port-visit history and picking the port with
 * the most visits (ties broken by total dwell time).
 */
export async function lookupVesselHomePort(token: string, imoRaw: string): Promise<GfwVesselHomePortResult> {
  const imo = imoRaw.trim();

  try {
    const { vesselIds, identity } = await findVesselIdsForImo(token, imo);

    if (vesselIds.length === 0) {
      return { imo, error: "No vessel found for this IMO" };
    }

    const visits = await fetchPortVisits(token, vesselIds);
    const topPorts = rankPorts(visits);

    return {
      imo,
      shipname: identity?.shipname,
      flag: identity?.flag,
      callsign: identity?.callsign,
      vesselIds,
      inferredHomePort: topPorts[0] ?? null,
      portVisitCount: visits.length,
      topPorts: topPorts.slice(0, 5),
    };
  } catch (error) {
    return { imo, error: error instanceof Error ? error.message : "Lookup failed" };
  }
}

/** Looks up multiple IMOs with a small concurrency cap to avoid hammering the API. */
export async function lookupVesselHomePorts(
  token: string,
  imos: string[],
  concurrency = 4
): Promise<GfwVesselHomePortResult[]> {
  const queue = [...imos];
  const results: GfwVesselHomePortResult[] = [];

  async function worker() {
    while (queue.length > 0) {
      const imo = queue.shift();
      if (!imo) break;
      results.push(await lookupVesselHomePort(token, imo));
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, imos.length) }, worker));

  const order = new Map(imos.map((imo, i) => [imo.trim(), i]));
  return results.sort((a, b) => (order.get(a.imo) ?? 0) - (order.get(b.imo) ?? 0));
}
