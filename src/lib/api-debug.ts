import type { ApiRequestRound, ApiTurnDebug, TokenUsage } from "./types";

const MAX_STRING_PREVIEW = 200;

function truncateString(value: string, label: string): string {
  if (value.length <= MAX_STRING_PREVIEW) {
    return value;
  }
  return `[${label}: ${value.length.toLocaleString()} characters, truncated for display] ${value.slice(0, MAX_STRING_PREVIEW)}…`;
}

export function sanitizeForDebugDisplay(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    if (value.length > MAX_STRING_PREVIEW) {
      return truncateString(value, "string");
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeForDebugDisplay);
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};

    for (const [key, nested] of Object.entries(record)) {
      if (key === "data" && typeof nested === "string" && nested.length > MAX_STRING_PREVIEW) {
        output[key] = `[base64: ${nested.length.toLocaleString()} characters]`;
        continue;
      }

      if (
        key === "source" &&
        nested &&
        typeof nested === "object" &&
        "data" in (nested as Record<string, unknown>) &&
        typeof (nested as Record<string, unknown>).data === "string"
      ) {
        const source = nested as Record<string, unknown>;
        output[key] = {
          ...source,
          data: `[base64: ${String(source.data).length.toLocaleString()} characters]`,
        };
        continue;
      }

      output[key] = sanitizeForDebugDisplay(nested);
    }

    return output;
  }

  return value;
}

export function sumTokenUsage(rounds: ApiRequestRound[]): TokenUsage {
  return rounds.reduce(
    (total, round) => ({
      input_tokens: total.input_tokens + round.usage.input_tokens,
      output_tokens: total.output_tokens + round.usage.output_tokens,
    }),
    { input_tokens: 0, output_tokens: 0 }
  );
}

export function formatTokenUsage(usage: TokenUsage): string {
  const total = usage.input_tokens + usage.output_tokens;
  return `${usage.input_tokens.toLocaleString()} in · ${usage.output_tokens.toLocaleString()} out · ${total.toLocaleString()} total`;
}
