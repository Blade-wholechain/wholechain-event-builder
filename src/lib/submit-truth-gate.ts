import type { IntegrationCallDebug } from "./types";

const WRITE_TOOL_NAMES = new Set([
  "create_product",
  "create_location",
  "submit_events",
  "submit_receive_event",
  "delete_event",
]);

const WRITE_PATHS = new Set(["Products", "Locations", "Events"]);

/**
 * Affirmative "I successfully wrote to Wholechain" phrases.
 * Matched with a negation window so "nothing was sent" / "I did not submit" do not count.
 */
const AFFIRMATIVE_CLAIM_PATTERNS: RegExp[] = [
  /\bsuccessfully\s+(?:submitted|sent|posted|created|deleted|uploaded)\b/gi,
  /\b(?:has|have)\s+been\s+(?:submitted|sent|posted|created|deleted)\b/gi,
  /\b(?:were|was)\s+(?:submitted|sent|posted|created|deleted)\b/gi,
  /\bi\s+(?:have\s+)?(?:submitted|sent|posted|created|deleted)\b/gi,
  /\b(?:submitted|sent|posted)\s+to\s+wholechain\b/gi,
  /\bevents?\s+(?:have\s+been|were)\s+(?:submitted|sent|posted)\b/gi,
  /\bpayload\s+(?:was\s+)?(?:sent|submitted|posted)\b/gi,
  /\ball\s+(?:items?|events?|products?|locations?)\s+(?:were\s+)?(?:submitted|sent|posted|created)\b/gi,
];

const NEGATION_BEFORE_RE =
  /\b(not|never|no|n'?t|cannot|can'?t|won'?t|will\s+not|did\s+not|didn'?t|do\s+not|don'?t|without|nothing|neither|nor|should\s+not|shouldn'?t|have\s+not|haven'?t|has\s+not|hasn'?t|unable)\b/i;

/** Clear refusal to invent/submit without real data — must not trigger write verification. */
const CLEAR_REFUSAL_RE =
  /\b(cannot|can'?t|won'?t|will\s+not|refuse|declined?|do\s+not|don'?t|should\s+not|shouldn'?t|need\s+real|without\s+real|not\s+invent|random)\b[\s\S]{0,120}\b(submit|send|post|commission|event|payload|wholechain)\b|\b(submit|send|post|commission|event|payload)\b[\s\S]{0,120}\b(cannot|can'?t|won'?t|will\s+not|refuse|declined?|real\s+data|master\s+data|confirmation)\b/i;

const BULK_SUBMIT_MARKER = "[Confirm and submit all remaining items from UI]";

const EXPLICIT_SUBMIT_ASK_RE =
  /\b(submit|send|post)\b[\s\S]{0,80}\b(event|events|payload|wholechain|product|location)\b|\b(event|events|payload|product|location)\b[\s\S]{0,80}\b(submit|send|post)\b/i;

export function isWriteToolName(name: string): boolean {
  return WRITE_TOOL_NAMES.has(name);
}

export function isWriteIntegrationCall(call: IntegrationCallDebug): boolean {
  if (call.method !== "POST" && call.method !== "DELETE") {
    return false;
  }
  const pathRoot = call.path.split("/")[0] ?? "";
  return WRITE_PATHS.has(pathRoot) || call.path.startsWith("Events/");
}

export function hasSuccessfulWrite(calls: IntegrationCallDebug[]): boolean {
  return calls.some((call) => isWriteIntegrationCall(call) && call.ok);
}

export function hasWriteAttempt(calls: IntegrationCallDebug[], toolCalls: string[]): boolean {
  return (
    toolCalls.some(isWriteToolName) || calls.some((call) => isWriteIntegrationCall(call))
  );
}

function matchHasNegationBefore(text: string, matchIndex: number): boolean {
  const start = Math.max(0, matchIndex - 56);
  return NEGATION_BEFORE_RE.test(text.slice(start, matchIndex));
}

/** True only for affirmative success claims, not refusals like "nothing was sent". */
export function claimsWriteSuccess(text: string): boolean {
  for (const pattern of AFFIRMATIVE_CLAIM_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (!matchHasNegationBefore(text, match.index)) {
        return true;
      }
    }
  }
  return false;
}

export function isClearWriteRefusal(text: string): boolean {
  return CLEAR_REFUSAL_RE.test(text) && !claimsWriteSuccess(text);
}

export function userRequestedWrite(lastUserText: string): boolean {
  const trimmed = lastUserText.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.includes(BULK_SUBMIT_MARKER)) {
    return true;
  }
  return EXPLICIT_SUBMIT_ASK_RE.test(trimmed);
}

/** True when this turn must end with a real Integration write (or an honest failure). */
export function needsWriteVerification(params: {
  lastUserText: string;
  assistantText: string;
}): boolean {
  const bulkSubmit = params.lastUserText.includes(BULK_SUBMIT_MARKER);

  // Refusing to invent/submit random data is valid — do not force a write retry.
  if (!bulkSubmit && isClearWriteRefusal(params.assistantText)) {
    return false;
  }

  // Bulk submit always requires a write. Soft "please submit" may still show
  // confirmation tables — only force/verify when the model also claims success.
  return bulkSubmit || claimsWriteSuccess(params.assistantText);
}

export const FORCE_WRITE_RETRY_MESSAGE = `[System — submission verification]
A Wholechain write was claimed or required (Submit all), but no tool result showed success: true for create_product, create_location, submit_events, or delete_event.

Call the required tool(s) with confirmed values now, OR give a brief refusal (missing confirmation/IDs/error). Do not discuss this verification message with the user.`;

/** Replace false success claims with an honest status for the user. */
export function gateFalseWriteSuccessContent(params: {
  content: string;
  integrationCalls: IntegrationCallDebug[];
  toolCalls: string[];
  lastUserText: string;
}): { content: string; blockedFalseSuccess: boolean } {
  const { content, integrationCalls, toolCalls, lastUserText } = params;
  const verify = needsWriteVerification({ lastUserText, assistantText: content });
  if (!verify) {
    return { content, blockedFalseSuccess: false };
  }

  if (hasSuccessfulWrite(integrationCalls)) {
    return { content, blockedFalseSuccess: false };
  }

  // After a clean refusal (non-bulk), keep the assistant's explanation.
  if (!lastUserText.includes(BULK_SUBMIT_MARKER) && isClearWriteRefusal(content)) {
    return { content, blockedFalseSuccess: false };
  }

  const attempted = hasWriteAttempt(integrationCalls, toolCalls);
  const failedCalls = integrationCalls.filter(
    (call) => isWriteIntegrationCall(call) && !call.ok
  );

  if (attempted && failedCalls.length) {
    const details = failedCalls
      .map(
        (call) =>
          `- ${call.label} → ${call.method} ${call.path}: HTTP ${call.status} ${call.statusText}`
      )
      .join("\n");
    return {
      content: `**Nothing was successfully written to Wholechain.**\n\nWrite attempt(s) failed:\n${details}\n\nCheck the Integration request log below for the exact request/response. Fix the error and try again — do not assume the payload was accepted.`,
      blockedFalseSuccess: true,
    };
  }

  return {
    content: `**Nothing was sent to Wholechain.**\n\nThe assistant reported a submit/create/delete, or you asked to send a payload, but no Integration API write ran this turn (no successful \`submit_events\` / \`create_product\` / \`create_location\` / \`delete_event\` call).\n\nPlease click **Submit all to Wholechain** again, or say "submit the events now" so the tools are actually invoked.`,
    blockedFalseSuccess: true,
  };
}
