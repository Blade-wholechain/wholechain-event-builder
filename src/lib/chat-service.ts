import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam, ToolResultBlockParam } from "@anthropic-ai/sdk/resources/messages/messages.mjs";
import { CLAUDE_TOOLS, buildSystemPrompt } from "./system-prompt";
import { resolveClaudeModel } from "./claude-models";
import { sanitizeForDebugDisplay, sumTokenUsage } from "./api-debug";
import { compactJson, prepareMasterDataForClaudeMatching, optimizeMessagesForApi, truncateEventDetailsData } from "./token-optimize";
import { captureIntegrationCallFromTool } from "./integration-debug";
import {
  FORCE_WRITE_RETRY_MESSAGE,
  gateFalseWriteSuccessContent,
  hasSuccessfulWrite,
  needsWriteVerification,
} from "./submit-truth-gate";
import type {
  AnthropicRequestSnapshot,
  ApiRequestRound,
  ApiTurnDebug,
  ChatAttachment,
  ChatMessage,
  ContextMode,
  IntegrationCallDebug,
  TokenUsage,
  WholechainConfig,
  WorkflowContext,
} from "./types";
import { withAnthropicRetry } from "./anthropic-retry";
import {
  createLocations,
  createProducts,
  getEventDetails,
  getInventory,
  getLocations,
  getProducts,
  deleteEvent,
  submitEvents,
  summarizeInventoryForClaude,
  summarizeLocationsForClaude,
  summarizeProductsForClaude,
} from "./wholechain";

import { createAnthropicClient } from "./resolve-anthropic-key";

function buildContentBlocks(
  text: string,
  attachments?: ChatAttachment[]
): Anthropic.MessageParam["content"] {
  const blocks: Anthropic.ContentBlockParam[] = [];

  if (attachments?.length) {
    for (const attachment of attachments) {
      if (attachment.mediaType.startsWith("image/")) {
        blocks.push({
          type: "image",
          source: {
            type: "base64",
            media_type: attachment.mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: attachment.base64,
          },
        });
      } else if (attachment.mediaType === "application/pdf") {
        blocks.push({
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: attachment.base64,
          },
        });
      } else if (attachment.mediaType.startsWith("text/")) {
        const decoded = Buffer.from(attachment.base64, "base64").toString("utf-8");
        blocks.push({
          type: "text",
          text: `[Attached file: ${attachment.name}]\n\n${decoded}`,
        });
      } else {
        blocks.push({
          type: "text",
          text: `[Attached file: ${attachment.name} (${attachment.mediaType}) — binary content not shown inline]`,
        });
      }
    }
  }

  if (text.trim()) {
    blocks.push({ type: "text", text });
  }

  if (blocks.length === 0) {
    blocks.push({ type: "text", text: "(empty message)" });
  }

  return blocks;
}

function toAnthropicMessages(messages: ChatMessage[]): MessageParam[] {
  return messages.map((message) => ({
    role: message.role,
    content: buildContentBlocks(message.content, message.attachments),
  }));
}

/** Cache the stable conversation prefix so repeat calls in a thread cost less. */
function applyConversationCacheBreakpoint(messages: MessageParam[]): MessageParam[] {
  if (messages.length < 2) {
    return messages;
  }

  const cacheIndex = messages.length - 2;

  return messages.map((message, index) => {
    if (index !== cacheIndex) {
      return message;
    }

    if (typeof message.content === "string") {
      return {
        ...message,
        content: [
          {
            type: "text" as const,
            text: message.content,
            cache_control: { type: "ephemeral" as const },
          },
        ],
      };
    }

    if (!Array.isArray(message.content) || message.content.length === 0) {
      return message;
    }

    const content = message.content.map((block, blockIndex) =>
      blockIndex === message.content.length - 1
        ? { ...block, cache_control: { type: "ephemeral" as const } }
        : block
    );

    return { ...message, content };
  });
}

function prepareMessagesForApi(
  messages: ChatMessage[],
  contextMode: ContextMode,
  tokenSaverMode: boolean
): ChatMessage[] {
  if (contextMode === "full" && !tokenSaverMode) {
    return messages;
  }

  return optimizeMessagesForApi(messages, {
    contextMode,
    stripHistoricalAttachments: tokenSaverMode || contextMode !== "full",
    truncateAssistantHistory: tokenSaverMode || contextMode !== "full",
  });
}

async function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  config: WholechainConfig,
  tokenSaverMode: boolean,
  callId: string
): Promise<{ content: string; integrationCall?: IntegrationCallDebug }> {
  try {
    if (toolName === "get_products") {
      const { products, count, meta } = await getProducts(config);
      const maxItems = tokenSaverMode ? 500 : 2000;
      const prepared = prepareMasterDataForClaudeMatching(
        products,
        undefined,
        (p) =>
          [p.id, p.name, p.gtin, p.externalIdentifier, p.description].filter(Boolean).join(" "),
        maxItems
      );
      return {
        content: compactJson({
          success: true,
          totalInAccount: count,
          returned: prepared.items.length,
          truncated: prepared.truncated,
          apiFetch: {
            rawFromApi: meta.rawFromApi,
            normalized: count,
            droppedDuringNormalize: meta.droppedDuringNormalize,
            pagesFetched: meta.pagesFetched,
            reportedTotal: meta.reportedTotal,
            endpoint: `GET /Integration/Products`,
          },
          matchingNote:
            "Full catalog returned for semantic matching. Compare document names/IDs against all records using fuzzy reasoning — exact text match is not required.",
          products: summarizeProductsForClaude(prepared.items),
        }),
      };
    }

    if (toolName === "get_locations") {
      const { locations, count, meta } = await getLocations(config);
      const maxItems = tokenSaverMode ? 500 : 2000;
      const prepared = prepareMasterDataForClaudeMatching(
        locations,
        undefined,
        (l) =>
          [
            l.id,
            l.name,
            l.gln,
            l.externalIdentifier,
            l.tradePartnerName,
            l.address?.displayAddress,
            l.address?.city,
            l.address?.state,
            l.address?.country,
          ]
            .filter(Boolean)
            .join(" "),
        maxItems
      );
      return {
        content: compactJson({
          success: true,
          totalInAccount: count,
          returned: prepared.items.length,
          truncated: prepared.truncated,
          apiFetch: {
            rawFromApi: meta.rawFromApi,
            normalized: count,
            droppedDuringNormalize: meta.droppedDuringNormalize,
            duplicatesSkipped: meta.duplicatesSkipped,
            pagesFetched: meta.pagesFetched,
            reportedTotal: meta.reportedTotal,
            endpoint: `GET /Integration/Locations`,
          },
          matchingNote:
            "Full catalog returned for semantic matching. When the user asks how many locations exist, state totalInAccount exactly from this response. If reportedTotal > totalInAccount, mention records may be missing. Do not guess a lower count.",
          locations: summarizeLocationsForClaude(prepared.items),
        }),
      };
    }

    if (toolName === "lookup_event_details") {
      const lotSerial =
        typeof toolInput.lot_serial === "string" ? toolInput.lot_serial : undefined;
      const purchaseOrder =
        typeof toolInput.purchase_order === "string" ? toolInput.purchase_order : undefined;
      const performTraceback =
        typeof toolInput.perform_traceback === "boolean"
          ? toolInput.perform_traceback
          : undefined;

      if (!lotSerial?.trim() && !purchaseOrder?.trim()) {
        return {
          content: JSON.stringify({
            success: false,
            error: "Provide at least one of lot_serial or purchase_order.",
          }),
        };
      }

      const { data } = await getEventDetails(config, {
        lotSerial,
        purchaseOrder,
        performTraceback,
      });

      return {
        content: compactJson({
          success: true,
          query: {
            lotSerial: lotSerial?.trim() || null,
            purchaseOrder: purchaseOrder?.trim() || null,
            performTraceback: performTraceback ?? true,
          },
          data: tokenSaverMode ? truncateEventDetailsData(data) : data,
        }),
      };
    }

    if (toolName === "get_inventory") {
      const productIds = Array.isArray(toolInput.product_ids)
        ? toolInput.product_ids.filter((id): id is string => typeof id === "string")
        : typeof toolInput.product_id === "string"
          ? [toolInput.product_id]
          : [];
      const locationIds = Array.isArray(toolInput.location_ids)
        ? toolInput.location_ids.filter((id): id is string => typeof id === "string")
        : typeof toolInput.location_id === "string"
          ? [toolInput.location_id]
          : [];
      const asOf =
        typeof toolInput.as_of === "string" && toolInput.as_of.trim()
          ? toolInput.as_of.trim()
          : undefined;

      if (!productIds.length && !locationIds.length) {
        return {
          content: JSON.stringify({
            success: false,
            error: "Provide at least one of product_ids or location_ids.",
          }),
        };
      }

      const inventory = await getInventory(config, { productIds, locationIds });
      return {
        content: compactJson({
          success: true,
          query: {
            productIds,
            locationIds,
            asOf: asOf ?? null,
          },
          endpoint: "GET /Integration/Inventory",
          usageNote:
            "Inventory is a timeline per lot/location. When validating an event, use quantityAsOfEventTime (record with latest eventDate <= the event EventTime). quantityLatest is the most recent snapshot regardless of event time.",
          inventory: summarizeInventoryForClaude(inventory, asOf),
        }),
      };
    }

    if (toolName === "create_product") {
      const products = toolInput.products as Record<string, unknown>[] | undefined;
      if (!products?.length) {
        return {
          content: JSON.stringify({
            success: false,
            error: "No products provided. The products array is required.",
          }),
        };
      }

      const result = await createProducts(config, products);
      return {
        content: compactJson({
          success: result.ok,
          status: result.status,
          statusText: result.statusText,
          response: result.json ?? result.bodyText,
        }),
        integrationCall: captureIntegrationCallFromTool(
          toolName,
          toolInput,
          config,
          callId,
          result
        ) ?? undefined,
      };
    }

    if (toolName === "create_location") {
      const locations = toolInput.locations as Record<string, unknown>[] | undefined;
      if (!locations?.length) {
        return {
          content: JSON.stringify({
            success: false,
            error: "No locations provided. The locations array is required.",
          }),
        };
      }

      const result = await createLocations(config, locations);
      return {
        content: compactJson({
          success: result.ok,
          status: result.status,
          statusText: result.statusText,
          response: result.json ?? result.bodyText,
        }),
        integrationCall: captureIntegrationCallFromTool(
          toolName,
          toolInput,
          config,
          callId,
          result
        ) ?? undefined,
      };
    }

    if (toolName === "submit_events" || toolName === "submit_receive_event") {
      const events = toolInput.events as Record<string, unknown>[] | undefined;
      if (!events?.length) {
        return {
          content: JSON.stringify({
            success: false,
            error: "No events provided. The events array is required.",
          }),
        };
      }

      const result = await submitEvents(config, events);
      return {
        content: compactJson({
          success: result.ok,
          status: result.status,
          statusText: result.statusText,
          response: result.json ?? result.bodyText,
        }),
        integrationCall: captureIntegrationCallFromTool(
          toolName,
          toolInput,
          config,
          callId,
          result
        ) ?? undefined,
      };
    }

    if (toolName === "delete_event") {
      const eventId = toolInput.event_id as string | undefined;
      if (!eventId?.trim()) {
        return {
          content: JSON.stringify({
            success: false,
            error: "No event_id provided. The event_id is required.",
          }),
        };
      }

      const result = await deleteEvent(config, eventId);
      return {
        content: compactJson({
          success: result.ok,
          status: result.status,
          statusText: result.statusText,
          response: result.json ?? result.bodyText,
        }),
        integrationCall: captureIntegrationCallFromTool(
          toolName,
          toolInput,
          config,
          callId,
          result
        ) ?? undefined,
      };
    }

    return { content: JSON.stringify({ success: false, error: `Unknown tool: ${toolName}` }) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown tool execution error";
    const integrationCall = captureIntegrationCallFromTool(
      toolName,
      toolInput,
      config,
      callId,
      undefined,
      message
    );
    return {
      content: JSON.stringify({ success: false, error: message }),
      integrationCall: integrationCall ?? undefined,
    };
  }
}

export async function runChatWithTools(
  messages: ChatMessage[],
  config: WholechainConfig,
  claudeModel?: string,
  tokenSaverMode = true,
  contextMode: ContextMode = "recent",
  workflowContext?: WorkflowContext,
  anthropicApiKey?: string
): Promise<{
  content: string;
  toolCalls: string[];
  integrationCalls: IntegrationCallDebug[];
  model: string;
  debug: ApiTurnDebug;
  blockedFalseSuccess?: boolean;
}> {
  const anthropic = createAnthropicClient(anthropicApiKey);

  const model = resolveClaudeModel(claudeModel);
  const maxTokens = tokenSaverMode ? 4096 : 8192;
  const systemPrompt = buildSystemPrompt(workflowContext);
  const apiMessages = prepareMessagesForApi(messages, contextMode, tokenSaverMode);

  let anthropicMessages = toAnthropicMessages(apiMessages);
  const toolsWithCache = CLAUDE_TOOLS.map((tool, index) =>
    index === CLAUDE_TOOLS.length - 1
      ? { ...tool, cache_control: { type: "ephemeral" as const } }
      : tool
  );
  const toolCalls: string[] = [];
  const integrationCalls: IntegrationCallDebug[] = [];
  const debugRounds: ApiRequestRound[] = [];
  const maxIterations = 12;
  let writeRetryUsed = false;

  const lastUserText =
    [...messages].reverse().find((message) => message.role === "user")?.content ?? "";

  const finalizeTurn = (content: string) => {
    const gated = gateFalseWriteSuccessContent({
      content,
      integrationCalls,
      toolCalls,
      lastUserText,
    });
    return {
      content: gated.content,
      toolCalls,
      integrationCalls,
      model,
      debug: {
        model,
        rounds: debugRounds,
        totalUsage: sumTokenUsage(debugRounds),
      },
      blockedFalseSuccess: gated.blockedFalseSuccess,
    };
  };

  for (let i = 0; i < maxIterations; i++) {
    const messagesForRequest = applyConversationCacheBreakpoint(anthropicMessages);

    const requestSnapshot: AnthropicRequestSnapshot = {
      model,
      max_tokens: maxTokens,
      system: systemPrompt,
      tools: toolsWithCache,
      messages: sanitizeForDebugDisplay(messagesForRequest) as unknown[],
    };

    const response = await withAnthropicRetry(() =>
      anthropic.messages.create({
        model,
        max_tokens: maxTokens,
        system: [
          {
            type: "text",
            text: systemPrompt,
            cache_control: { type: "ephemeral" },
          },
        ],
        tools: toolsWithCache,
        messages: messagesForRequest,
      })
    );

    const usage: TokenUsage = {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
    };

    debugRounds.push({
      round: i + 1,
      usage,
      request: requestSnapshot,
    });

    const toolUseBlocks = response.content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
    );

    if (toolUseBlocks.length === 0 || response.stop_reason === "end_turn") {
      const textBlocks = response.content.filter(
        (block): block is Anthropic.TextBlock => block.type === "text"
      );
      const content =
        textBlocks.map((b) => b.text).join("\n") || "(No response generated)";

      const shouldForceWrite =
        !writeRetryUsed &&
        !hasSuccessfulWrite(integrationCalls) &&
        needsWriteVerification({ lastUserText, assistantText: content });

      if (shouldForceWrite && i < maxIterations - 1) {
        writeRetryUsed = true;
        anthropicMessages.push({
          role: "assistant",
          content: response.content,
        });
        anthropicMessages.push({
          role: "user",
          content: FORCE_WRITE_RETRY_MESSAGE,
        });
        continue;
      }

      return finalizeTurn(content);
    }

    anthropicMessages.push({
      role: "assistant",
      content: response.content,
    });

    const toolResults: ToolResultBlockParam[] = [];

    for (const toolUse of toolUseBlocks) {
      toolCalls.push(toolUse.name);
      const { content: result, integrationCall } = await executeTool(
        toolUse.name,
        toolUse.input as Record<string, unknown>,
        config,
        tokenSaverMode,
        toolUse.id
      );
      if (integrationCall) {
        integrationCalls.push(integrationCall);
      }
      toolResults.push({
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: result,
      });
    }

    anthropicMessages.push({
      role: "user",
      content: toolResults,
    });
  }

  return finalizeTurn(
    "I reached the maximum number of tool-call rounds for this turn. If you were creating products or locations, I should batch them into one create_product and one create_location call — please say \"continue\" and I will retry with batched requests."
  );
}
