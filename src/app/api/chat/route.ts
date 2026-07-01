import { NextRequest, NextResponse } from "next/server";
import { runChatWithTools } from "@/lib/chat-service";
import {
  formatAnthropicClientError,
  isRetryableAnthropicError,
} from "@/lib/anthropic-retry";
import type { ChatMessage, ContextMode, WholechainConfig, WorkflowContext } from "@/lib/types";
import { DEFAULT_WHOLECHAIN_CONFIG } from "@/lib/types";

export const maxDuration = 120;

interface ChatRequestBody {
  messages: ChatMessage[];
  config?: Partial<WholechainConfig> & {
    claudeModel?: string;
    tokenSaverMode?: boolean;
    contextMode?: ContextMode;
    anthropicApiKey?: string;
  };
  workflowContext?: WorkflowContext;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequestBody;

    if (!body.messages?.length) {
      return NextResponse.json({ error: "Messages are required." }, { status: 400 });
    }

    const config: WholechainConfig = {
      ...DEFAULT_WHOLECHAIN_CONFIG,
      ...body.config,
      environment: body.config?.environment ?? "sandbox",
      apiKey: body.config?.apiKey?.trim() || process.env.WHOLECHAIN_API_KEY || "",
    };

    const result = await runChatWithTools(
      body.messages,
      config,
      body.config?.claudeModel,
      body.config?.tokenSaverMode ?? true,
      body.config?.contextMode ?? "recent",
      body.workflowContext,
      body.config?.anthropicApiKey
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      {
        error: formatAnthropicClientError(error),
        retryable: isRetryableAnthropicError(error),
      },
      { status: 500 }
    );
  }
}
