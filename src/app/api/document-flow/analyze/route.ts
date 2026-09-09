import { NextRequest, NextResponse } from "next/server";
import { formatAnthropicClientError, isRetryableAnthropicError } from "@/lib/anthropic-retry";
import { runDocumentFlowAnalysis } from "@/lib/document-flow-service";
import type { ChatAttachment, WholechainConfig } from "@/lib/types";
import { DEFAULT_WHOLECHAIN_CONFIG } from "@/lib/types";

export const maxDuration = 120;

interface AnalyzeRequestBody {
  attachments: ChatAttachment[];
  flowName?: string;
  config?: Partial<WholechainConfig> & {
    claudeModel?: string;
    anthropicApiKey?: string;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as AnalyzeRequestBody;

    if (!body.attachments?.length) {
      return NextResponse.json({ error: "At least one document is required." }, { status: 400 });
    }

    const config: WholechainConfig = {
      ...DEFAULT_WHOLECHAIN_CONFIG,
      ...body.config,
      environment: body.config?.environment ?? "sandbox",
      apiKey: body.config?.apiKey?.trim() || process.env.WHOLECHAIN_API_KEY || "",
    };

    const result = await runDocumentFlowAnalysis(
      body.attachments,
      config,
      body.config?.claudeModel,
      body.flowName,
      body.config?.anthropicApiKey
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("Document flow analyze error:", error);
    return NextResponse.json(
      {
        error: formatAnthropicClientError(error),
        retryable: isRetryableAnthropicError(error),
      },
      { status: 500 }
    );
  }
}
