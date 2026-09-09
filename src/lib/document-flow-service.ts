import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages/messages.mjs";
import { createAnthropicClient } from "./resolve-anthropic-key";
import { resolveClaudeModel } from "./claude-models";
import { withAnthropicRetry } from "./anthropic-retry";
import { compactJson } from "./token-optimize";
import {
  prepareMasterDataForClaudeMatching,
} from "./token-optimize";
import {
  getLocations,
  getProducts,
  summarizeLocationsForClaude,
  summarizeProductsForClaude,
} from "./wholechain";
import type { ChatAttachment, WholechainConfig } from "./types";
import {
  DOCUMENT_FLOW_ANALYZE_TOOLS,
  DOCUMENT_FLOW_SYSTEM_PROMPT,
} from "./document-flow-prompt";
import {
  parseDocumentDiagramContent,
  enrichDiagramWithMissingNodes,
  countDiagramEvents,
  type ParsedDiagramNode,
} from "./document-diagram-blocks";
import type { DocumentFlowEdge } from "./types";

function buildAttachmentBlocks(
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
            media_type: attachment.mediaType as
              | "image/jpeg"
              | "image/png"
              | "image/gif"
              | "image/webp",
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
          text: `[Attached file: ${attachment.name} (${attachment.mediaType})]`,
        });
      }
    }
  }

  if (text.trim()) {
    blocks.push({ type: "text", text });
  }

  if (blocks.length === 0) {
    blocks.push({ type: "text", text: "Analyze the attached documents." });
  }

  return blocks;
}

async function executeAnalyzeTool(
  toolName: string,
  config: WholechainConfig
): Promise<string> {
  if (toolName === "get_products") {
    const { products, count, meta } = await getProducts(config);
    const prepared = prepareMasterDataForClaudeMatching(
      products,
      undefined,
      (product) =>
        [product.id, product.name, product.gtin, product.externalIdentifier, product.description]
          .filter(Boolean)
          .join(" "),
      2000
    );
    return compactJson({
      success: true,
      totalInAccount: count,
      returned: prepared.items.length,
      truncated: prepared.truncated,
      apiFetch: meta,
      products: summarizeProductsForClaude(prepared.items),
    });
  }

  if (toolName === "get_locations") {
    const { locations, count, meta } = await getLocations(config);
    const prepared = prepareMasterDataForClaudeMatching(
      locations,
      undefined,
        (location) =>
          [
            location.id,
            location.name,
            location.gln,
            location.tradePartnerName,
            location.address?.city,
            location.address?.country,
          ]
            .filter(Boolean)
            .join(" "),
      2000
    );
    return compactJson({
      success: true,
      totalInAccount: count,
      returned: prepared.items.length,
      truncated: prepared.truncated,
      apiFetch: meta,
      locations: summarizeLocationsForClaude(prepared.items),
    });
  }

  return JSON.stringify({ success: false, error: `Unknown tool: ${toolName}` });
}

export interface DocumentFlowAnalyzeResult {
  nodes: ParsedDiagramNode[];
  edges: DocumentFlowEdge[];
  summary: string;
  rawContent: string;
}

export async function runDocumentFlowAnalysis(
  attachments: ChatAttachment[],
  config: WholechainConfig,
  claudeModel?: string,
  flowName?: string,
  anthropicApiKey?: string
): Promise<DocumentFlowAnalyzeResult> {
  const anthropic = createAnthropicClient(anthropicApiKey);
  const model = resolveClaudeModel(claudeModel);

  const userText = flowName
    ? `Analyze the attached documents and build a Wholechain event DAG for flow "${flowName}".`
    : "Analyze the attached documents and build a Wholechain event DAG.";

  const messages: MessageParam[] = [
    {
      role: "user",
      content: buildAttachmentBlocks(userText, attachments),
    },
  ];

  let response = await withAnthropicRetry(() =>
    anthropic.messages.create({
      model,
      max_tokens: 8192,
      system: DOCUMENT_FLOW_SYSTEM_PROMPT,
      tools: DOCUMENT_FLOW_ANALYZE_TOOLS,
      messages,
    })
  );

  const toolNames: string[] = [];

  while (response.stop_reason === "tool_use") {
    const toolBlocks = response.content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
    );

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const toolBlock of toolBlocks) {
      toolNames.push(toolBlock.name);
      const result = await executeAnalyzeTool(toolBlock.name, config);
      toolResults.push({
        type: "tool_result",
        tool_use_id: toolBlock.id,
        content: result,
      });
    }

    messages.push({ role: "assistant", content: response.content });
    messages.push({ role: "user", content: toolResults });

    response = await withAnthropicRetry(() =>
      anthropic.messages.create({
        model,
        max_tokens: 8192,
        system: DOCUMENT_FLOW_SYSTEM_PROMPT,
        tools: DOCUMENT_FLOW_ANALYZE_TOOLS,
        messages,
      })
    );
  }

  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text"
  );
  const rawContent = textBlocks.map((block) => block.text).join("\n");
  const diagram = parseDocumentDiagramContent(rawContent);

  if (!diagram) {
    throw new Error(
      "Claude did not return a valid wholechain-document-diagram block. Try again or upload clearer documents."
    );
  }

  const enriched = enrichDiagramWithMissingNodes(diagram.nodes, diagram.edges);

  if (countDiagramEvents(enriched) === 0) {
    throw new Error(
      "Analysis returned no Wholechain events — only master data. The diagram must include at least one node with kind: \"event\" and an eventType (receive, ship, commission, etc.). Try again or upload a clearer document."
    );
  }

  return {
    nodes: enriched,
    edges: diagram.edges,
    summary: diagram.summary ?? rawContent.split("```")[0].trim(),
    rawContent,
  };
}
