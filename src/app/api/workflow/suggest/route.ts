import { NextRequest, NextResponse } from "next/server";
import type { Anthropic } from "@anthropic-ai/sdk";
import { resolveClaudeModel } from "@/lib/claude-models";
import {
  formatAnthropicClientError,
  isRetryableAnthropicError,
  withAnthropicRetry,
} from "@/lib/anthropic-retry";
import { createAnthropicClient } from "@/lib/resolve-anthropic-key";
import { WORKFLOW_SUGGEST_SYSTEM_PROMPT } from "@/lib/workflow-suggest-prompt";
import type { ChatAttachment, WholechainEventType } from "@/lib/types";

export const maxDuration = 120;

interface SuggestRequestBody {
  attachments?: ChatAttachment[];
  description?: string;
  claudeModel?: string;
  anthropicApiKey?: string;
}

interface SuggestedStage {
  eventType: WholechainEventType;
  label?: string;
  rationale?: string;
}

interface SuggestResponse {
  summary: string;
  suggestedStages: SuggestedStage[];
}

const VALID_EVENT_TYPES: WholechainEventType[] = [
  "receive",
  "ship",
  "commission",
  "decommission",
  "transform",
  "aggregation",
  "disaggregation",
];

function buildContentBlocks(
  description: string,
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
          text: `[Attached file: ${attachment.name} (${attachment.mediaType})]`,
        });
      }
    }
  }

  const text =
    description.trim() ||
    (attachments?.length
      ? "Analyze the attached document(s) and suggest a Wholechain event workflow."
      : "Suggest a typical Wholechain event workflow.");

  blocks.push({ type: "text", text });
  return blocks;
}

function parseSuggestResponse(text: string): SuggestResponse {
  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Could not parse workflow suggestion from Claude response.");
  }

  const parsed = JSON.parse(jsonMatch[0]) as {
    summary?: string;
    suggestedStages?: SuggestedStage[];
  };

  const stages = (parsed.suggestedStages ?? []).filter((stage) =>
    VALID_EVENT_TYPES.includes(stage.eventType)
  );

  if (!stages.length) {
    throw new Error("Claude did not return any valid workflow stages.");
  }

  return {
    summary: parsed.summary?.trim() || "Suggested workflow based on your documents.",
    suggestedStages: stages,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SuggestRequestBody;
    const attachments = body.attachments ?? [];
    const description = body.description ?? "";

    if (!attachments.length && !description.trim()) {
      return NextResponse.json(
        { error: "Provide at least one document or a description." },
        { status: 400 }
      );
    }

    const anthropic = createAnthropicClient(body.anthropicApiKey);
    const model = resolveClaudeModel(body.claudeModel);
    const response = await withAnthropicRetry(() =>
      anthropic.messages.create({
        model,
        max_tokens: 2048,
        system: WORKFLOW_SUGGEST_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: buildContentBlocks(description, attachments),
          },
        ],
      })
    );

    const textBlocks = response.content.filter(
      (block): block is Anthropic.TextBlock => block.type === "text"
    );
    const text = textBlocks.map((b) => b.text).join("\n");
    const result = parseSuggestResponse(text);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Workflow suggest API error:", error);
    return NextResponse.json(
      {
        error: formatAnthropicClientError(error),
        retryable: isRetryableAnthropicError(error),
      },
      { status: 500 }
    );
  }
}
