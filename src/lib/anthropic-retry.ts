const RETRYABLE_NETWORK_CODES = new Set([
  "ERR_SSL_SSL/TLS_ALERT_BAD_RECORD_MAC",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
  "ERR_NETWORK",
]);

function getErrorCause(error: unknown): { code?: string; errno?: string; message?: string } | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (!cause || typeof cause !== "object") {
    return undefined;
  }
  return cause as { code?: string; errno?: string; message?: string };
}

export function isRetryableAnthropicError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  if (
    message.includes("connection error") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("socket hang up")
  ) {
    return true;
  }

  const cause = getErrorCause(error);
  if (cause?.code && RETRYABLE_NETWORK_CODES.has(cause.code)) {
    return true;
  }
  if (cause?.errno && RETRYABLE_NETWORK_CODES.has(cause.errno)) {
    return true;
  }

  const causeMessage = cause?.message?.toLowerCase() ?? "";
  if (causeMessage.includes("ssl") || causeMessage.includes("tls")) {
    return true;
  }

  return false;
}

export function formatAnthropicClientError(error: unknown): string {
  if (isRetryableAnthropicError(error)) {
    return "Could not reach Claude (temporary network or SSL error). Check your internet connection, disable VPN or proxy if you use one, then try again.";
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return "An unexpected error occurred while contacting Claude.";
}

export async function withAnthropicRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isRetryableAnthropicError(error) || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }

  throw lastError;
}
