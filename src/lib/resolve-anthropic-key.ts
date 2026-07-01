import Anthropic from "@anthropic-ai/sdk";

export function resolveAnthropicApiKey(requestKey?: string): string {
  const key = requestKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim() || "";
  if (!key) {
    throw new Error(
      "Anthropic API key is not configured. Open Settings and paste your Claude API key."
    );
  }
  return key;
}

export function createAnthropicClient(requestKey?: string): Anthropic {
  return new Anthropic({ apiKey: resolveAnthropicApiKey(requestKey) });
}
