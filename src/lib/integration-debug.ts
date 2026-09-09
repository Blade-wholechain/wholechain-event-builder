import { normalizeEventsPayload } from "./event-payload";
import { normalizeLocationsCreatePayload } from "./location-payload";
import type {
  IntegrationCallDebug,
  IntegrationSubmitResult,
  WholechainConfig,
  WholechainEnvironment,
} from "./types";
import { WHOLECHAIN_INTEGRATION_BASE } from "./types";

export function integrationPathUrl(environment: WholechainEnvironment, path: string): string {
  return `${WHOLECHAIN_INTEGRATION_BASE[environment]}/${path}`;
}

export function buildIntegrationCallDebug(params: {
  id: string;
  label: string;
  method: "POST" | "DELETE" | "GET";
  path: string;
  environment: WholechainEnvironment;
  requestBody: unknown;
  nodeIds?: string[];
  result?: IntegrationSubmitResult;
  error?: string;
}): IntegrationCallDebug {
  if (params.result) {
    return {
      id: params.id,
      label: params.label,
      method: params.method,
      path: params.path,
      url: integrationPathUrl(params.environment, params.path),
      requestBody: params.requestBody,
      status: params.result.status,
      statusText: params.result.statusText,
      ok: params.result.ok,
      response: params.result.json ?? params.result.bodyText,
      rawResponse: params.result.bodyText,
      nodeIds: params.nodeIds ?? [],
    };
  }

  const message = params.error ?? "Request failed";
  return {
    id: params.id,
    label: params.label,
    method: params.method,
    path: params.path,
    url: integrationPathUrl(params.environment, params.path),
    requestBody: params.requestBody,
    status: 0,
    statusText: "Error",
    ok: false,
    response: { error: message },
    rawResponse: message,
    nodeIds: params.nodeIds ?? [],
  };
}

const WRITE_TOOL_NAMES = new Set([
  "create_product",
  "create_location",
  "submit_events",
  "submit_receive_event",
  "delete_event",
]);

export function isWholechainWriteTool(toolName: string): boolean {
  return WRITE_TOOL_NAMES.has(toolName);
}

export function captureIntegrationCallFromTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  config: WholechainConfig,
  callId: string,
  result?: IntegrationSubmitResult,
  error?: string
): IntegrationCallDebug | null {
  if (!isWholechainWriteTool(toolName)) {
    return null;
  }

  if (toolName === "create_product") {
    const products = (toolInput.products as Record<string, unknown>[] | undefined) ?? [];
    return buildIntegrationCallDebug({
      id: callId,
      label: "Create products",
      method: "POST",
      path: "Products",
      environment: config.environment,
      requestBody: { Products: products },
      result,
      error,
    });
  }

  if (toolName === "create_location") {
    const locations = (toolInput.locations as Record<string, unknown>[] | undefined) ?? [];
    let normalized = locations;
    try {
      normalized = normalizeLocationsCreatePayload(locations);
    } catch {
      // show pre-normalization payload if validation fails
    }
    return buildIntegrationCallDebug({
      id: callId,
      label: "Create locations",
      method: "POST",
      path: "Locations",
      environment: config.environment,
      requestBody: { Locations: normalized },
      result,
      error,
    });
  }

  if (toolName === "submit_events" || toolName === "submit_receive_event") {
    const events = (toolInput.events as Record<string, unknown>[] | undefined) ?? [];
    return buildIntegrationCallDebug({
      id: callId,
      label: "Submit events",
      method: "POST",
      path: "Events",
      environment: config.environment,
      requestBody: { Events: normalizeEventsPayload(events) },
      nodeIds: [],
      result,
      error,
    });
  }

  if (toolName === "delete_event") {
    const eventId = typeof toolInput.event_id === "string" ? toolInput.event_id : "";
    const path = `Events/${encodeURIComponent(eventId)}`;
    return buildIntegrationCallDebug({
      id: callId,
      label: "Delete event",
      method: "DELETE",
      path,
      environment: config.environment,
      requestBody: { event_id: eventId },
      result,
      error,
    });
  }

  return null;
}
