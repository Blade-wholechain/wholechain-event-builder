import { NextRequest, NextResponse } from "next/server";
import {
  buildEventPayload,
  buildLocationPayload,
  buildProductPayload,
  getSubmitOrder,
} from "@/lib/document-flow-payload";
import { createLocations, createProducts, submitEvents } from "@/lib/wholechain";
import type {
  DocumentFlowEdge,
  DocumentFlowNode,
  IntegrationCallDebug,
  WholechainConfig,
  WholechainEnvironment,
} from "@/lib/types";
import { DEFAULT_WHOLECHAIN_CONFIG, WHOLECHAIN_INTEGRATION_BASE } from "@/lib/types";

export const maxDuration = 120;

interface SubmitRequestBody {
  nodes: DocumentFlowNode[];
  edges?: DocumentFlowEdge[];
  config?: Partial<WholechainConfig>;
}

interface NodeSubmitResult {
  nodeId: string;
  success: boolean;
  wholechainEventId?: string;
  error?: string;
  status?: number;
}

function integrationPathUrl(environment: WholechainEnvironment, path: string): string {
  return `${WHOLECHAIN_INTEGRATION_BASE[environment]}/${path}`;
}

function buildCallDebug(
  id: string,
  label: string,
  path: string,
  environment: WholechainEnvironment,
  requestBody: Record<string, unknown>,
  nodeIds: string[],
  result: Awaited<ReturnType<typeof submitEvents>>
): IntegrationCallDebug {
  return {
    id,
    label,
    method: "POST",
    path,
    url: integrationPathUrl(environment, path),
    requestBody,
    status: result.status,
    statusText: result.statusText,
    ok: result.ok,
    response: result.json ?? result.bodyText,
    rawResponse: result.bodyText,
    nodeIds,
  };
}

function extractEventId(
  payload: Record<string, unknown>,
  responseJson: unknown
): string | undefined {
  const fromPayload =
    typeof payload.Id === "string"
      ? payload.Id
      : typeof payload.id === "string"
        ? payload.id
        : undefined;

  if (fromPayload) {
    return fromPayload;
  }

  if (responseJson && typeof responseJson === "object") {
    const record = responseJson as Record<string, unknown>;
    if (typeof record.Id === "string") {
      return record.Id;
    }
    const events = record.Events;
    if (Array.isArray(events) && events.length) {
      const first = events[0];
      if (first && typeof first === "object") {
        const eventRecord = first as Record<string, unknown>;
        if (typeof eventRecord.Id === "string") {
          return eventRecord.Id;
        }
      }
    }
  }

  return undefined;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SubmitRequestBody;

    if (!body.nodes?.length) {
      return NextResponse.json({ error: "At least one node is required." }, { status: 400 });
    }

    const config: WholechainConfig = {
      ...DEFAULT_WHOLECHAIN_CONFIG,
      ...body.config,
      environment: body.config?.environment ?? "sandbox",
      apiKey: body.config?.apiKey?.trim() || process.env.WHOLECHAIN_API_KEY || "",
    };

    const ordered = getSubmitOrder(body.nodes, body.edges ?? []);
    const results: NodeSubmitResult[] = [];
    const integrationCalls: IntegrationCallDebug[] = [];

    const products = ordered
      .filter((node) => node.kind === "product")
      .map((node) => buildProductPayload(node.fields));
    const locations = ordered
      .filter((node) => node.kind === "location")
      .map((node) => buildLocationPayload(node.fields));
    const events = ordered
      .filter((node) => node.kind === "event")
      .map((node) => buildEventPayload(node));

    if (products.length) {
      const productNodes = ordered.filter((node) => node.kind === "product");
      const requestBody = { Products: products };
      try {
        const result = await createProducts(config, products);
        integrationCalls.push(
          buildCallDebug(
            "products",
            "Create products",
            "Products",
            config.environment,
            requestBody,
            productNodes.map((node) => node.id),
            result
          )
        );
        for (const node of productNodes) {
          results.push({
            nodeId: node.id,
            success: result.ok,
            error: result.ok ? undefined : result.bodyText || result.statusText,
            status: result.status,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Product create failed";
        integrationCalls.push({
          id: "products",
          label: "Create products",
          method: "POST",
          path: "Products",
          url: integrationPathUrl(config.environment, "Products"),
          requestBody: { Products: products },
          status: 0,
          statusText: "Error",
          ok: false,
          response: { error: message },
          rawResponse: message,
          nodeIds: productNodes.map((node) => node.id),
        });
        for (const node of productNodes) {
          results.push({ nodeId: node.id, success: false, error: message });
        }
      }
    }

    if (locations.length) {
      const locationNodes = ordered.filter((node) => node.kind === "location");
      const requestBody = { Locations: locations };
      try {
        const result = await createLocations(config, locations);
        integrationCalls.push(
          buildCallDebug(
            "locations",
            "Create locations",
            "Locations",
            config.environment,
            requestBody,
            locationNodes.map((node) => node.id),
            result
          )
        );
        for (const node of locationNodes) {
          results.push({
            nodeId: node.id,
            success: result.ok,
            error: result.ok ? undefined : result.bodyText || result.statusText,
            status: result.status,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Location create failed";
        integrationCalls.push({
          id: "locations",
          label: "Create locations",
          method: "POST",
          path: "Locations",
          url: integrationPathUrl(config.environment, "Locations"),
          requestBody: { Locations: locations },
          status: 0,
          statusText: "Error",
          ok: false,
          response: { error: message },
          rawResponse: message,
          nodeIds: locationNodes.map((node) => node.id),
        });
        for (const node of locationNodes) {
          results.push({ nodeId: node.id, success: false, error: message });
        }
      }
    }

    if (events.length) {
      const eventNodes = ordered.filter((node) => node.kind === "event");
      const requestBody = { Events: events };
      try {
        const result = await submitEvents(config, events);
        integrationCalls.push(
          buildCallDebug(
            "events",
            "Submit events",
            "Events",
            config.environment,
            requestBody,
            eventNodes.map((node) => node.id),
            result
          )
        );
        for (let index = 0; index < eventNodes.length; index += 1) {
          const node = eventNodes[index];
          const payload = events[index] ?? {};
          results.push({
            nodeId: node.id,
            success: result.ok,
            wholechainEventId: extractEventId(payload, result.json),
            error: result.ok ? undefined : result.bodyText || result.statusText,
            status: result.status,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Event submit failed";
        integrationCalls.push({
          id: "events",
          label: "Submit events",
          method: "POST",
          path: "Events",
          url: integrationPathUrl(config.environment, "Events"),
          requestBody: { Events: events },
          status: 0,
          statusText: "Error",
          ok: false,
          response: { error: message },
          rawResponse: message,
          nodeIds: eventNodes.map((node) => node.id),
        });
        for (const node of eventNodes) {
          results.push({ nodeId: node.id, success: false, error: message });
        }
      }
    }

    return NextResponse.json({ results, integrationCalls });
  } catch (error) {
    console.error("Document flow submit error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Submit failed",
      },
      { status: 500 }
    );
  }
}
