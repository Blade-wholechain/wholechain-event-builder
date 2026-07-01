import type { ChatMessage, ContextMode } from "./types";

export interface TokenOptimizeOptions {
  stripHistoricalAttachments?: boolean;
  truncateAssistantHistory?: boolean;
  maxAssistantChars?: number;
  maxMessages?: number;
  contextMode?: ContextMode;
}

const CONTEXT_LIMITS: Record<ContextMode, number | null> = {
  full: null,
  recent: 12,
  minimal: 6,
};

export function getContextLimit(contextMode: ContextMode): number | null {
  return CONTEXT_LIMITS[contextMode];
}

function attachmentNote(name: string): string {
  return `[Previously attached file "${name}" — content omitted from later API calls to save tokens. Refer to earlier analysis in this chat.]`;
}

function contextOmittedNote(omittedCount: number): string {
  return `[${omittedCount} earlier message(s) omitted from this API request to save tokens. Continue from the conversation below.]`;
}

/**
 * Reduces input tokens before sending to Anthropic.
 * UI/history in the browser stays unchanged — this only affects the API payload.
 */
export function optimizeMessagesForApi(
  messages: ChatMessage[],
  options: TokenOptimizeOptions = {}
): ChatMessage[] {
  const contextMode = options.contextMode ?? "recent";
  const limit = options.maxMessages ?? getContextLimit(contextMode) ?? messages.length;

  const opts = {
    stripHistoricalAttachments: options.stripHistoricalAttachments ?? contextMode !== "full",
    truncateAssistantHistory: options.truncateAssistantHistory ?? contextMode !== "full",
    maxAssistantChars: options.maxAssistantChars ?? (contextMode === "minimal" ? 2000 : 3500),
    maxMessages: limit,
  };

  let working = [...messages];
  let omittedCount = 0;

  if (contextMode !== "full" && working.length > opts.maxMessages) {
    omittedCount = working.length - opts.maxMessages;
    working = working.slice(-opts.maxMessages);
  }

  const lastAttachmentMessageIndex = findLastIndex(working, (m) =>
    Boolean(m.attachments?.length)
  );

  const optimized = working.map((message, index) => {
    let next: ChatMessage = message;

    if (
      opts.stripHistoricalAttachments &&
      message.attachments?.length &&
      index !== lastAttachmentMessageIndex
    ) {
      const names = message.attachments.map((a) => a.name).join(", ");
      next = {
        ...next,
        attachments: undefined,
        content: `${message.content}\n\n${attachmentNote(names)}`.trim(),
      };
    }

    if (
      opts.truncateAssistantHistory &&
      message.role === "assistant" &&
      message.content.length > opts.maxAssistantChars &&
      index !== working.length - 1
    ) {
      next = {
        ...next,
        content: `${message.content.slice(0, opts.maxAssistantChars)}\n\n[…assistant reply truncated for token savings…]`,
      };
    }

    return next;
  });

  if (omittedCount > 0 && optimized.length > 0) {
    optimized[0] = {
      ...optimized[0],
      content: `${contextOmittedNote(omittedCount)}\n\n${optimized[0].content}`.trim(),
    };
  }

  return optimized;
}

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) {
      return i;
    }
  }
  return -1;
}

export function compactJson(value: unknown): string {
  return JSON.stringify(value);
}

export function truncateEventDetailsData(data: unknown, maxResults = 25): unknown {
  if (!data || typeof data !== "object") {
    return data;
  }

  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.results)) {
    return data;
  }

  const total = record.results.length;
  if (total <= maxResults) {
    return data;
  }

  return {
    ...record,
    results: record.results.slice(0, maxResults),
    _truncated: `Showing first ${maxResults} of ${total} events to reduce token usage.`,
  };
}

/** UI typeahead — strict matching; only returns records that actually match the query. */
export function filterMasterDataBySearch<T>(
  items: T[],
  search: string | undefined,
  getSearchText: (item: T) => string,
  maxItems = 150
): T[] {
  return filterMasterDataForTypeahead(items, search, getSearchText, maxItems);
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2013\u2014\u2212]/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function termMatchesHaystack(haystack: string, term: string): boolean {
  if (term.length < 2) {
    return haystack.split(/\s+/).some((word) => word === term);
  }

  if (haystack.includes(term)) {
    return true;
  }

  const words = haystack.split(/\s+/).filter((word) => word.length >= 2);
  if (words.some((word) => word.startsWith(term))) {
    return true;
  }
  if (term.length >= 3 && words.some((word) => word.includes(term))) {
    return true;
  }
  if (
    term.length >= 4 &&
    words.some(
      (word) => word.length >= 4 && sharedPrefixLength(word, term) >= Math.min(4, term.length)
    )
  ) {
    return true;
  }

  return false;
}

export function filterMasterDataForTypeahead<T>(
  items: T[],
  search: string | undefined,
  getSearchText: (item: T) => string,
  maxItems = 100
): T[] {
  const query = normalizeSearchText(search ?? "");
  if (!query) {
    return items.slice(0, maxItems);
  }

  const terms = query.split(/\s+/).filter(Boolean);

  return items
    .map((item) => ({
      item,
      score: scoreTypeaheadItem(getSearchText(item), query, terms),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map(({ item }) => item);
}

function scoreTypeaheadItem(haystackRaw: string, query: string, terms: string[]): number {
  const haystack = normalizeSearchText(haystackRaw);
  if (!haystack) {
    return 0;
  }

  if (haystack.includes(query)) {
    return 200;
  }

  const meaningfulTerms = terms.filter((term) => term.length >= 2);
  if (!meaningfulTerms.length) {
    return 0;
  }

  let matchedTerms = 0;
  let score = 0;

  for (const term of meaningfulTerms) {
    if (termMatchesHaystack(haystack, term)) {
      matchedTerms += 1;
      score += term.length >= 5 ? 20 : 12;
    }
  }

  if (!matchedTerms) {
    return 0;
  }

  const distinctiveTerms = meaningfulTerms.filter((term) => term.length >= 4);
  const distinctiveMatched = distinctiveTerms.filter((term) =>
    termMatchesHaystack(haystack, term)
  ).length;

  if (meaningfulTerms.length >= 3) {
    if (distinctiveTerms.length >= 2 && distinctiveMatched < 2) {
      return 0;
    }
    if (distinctiveTerms.length < 2 && matchedTerms < meaningfulTerms.length) {
      return 0;
    }
  }

  return score;
}

export interface MasterDataForClaudeResult<T> {
  items: T[];
  totalInAccount: number;
  truncated: boolean;
}

/**
 * Returns master data for Claude to match semantically.
 * Never excludes records by keyword score — the model performs fuzzy matching.
 * Optional search only reorders (UI hint); large catalogs may be capped with truncation metadata.
 */
export function prepareMasterDataForClaudeMatching<T>(
  items: T[],
  search: string | undefined,
  getSearchText: (item: T) => string,
  maxItems: number
): MasterDataForClaudeResult<T> {
  const totalInAccount = items.length;
  if (!totalInAccount) {
    return { items: [], totalInAccount: 0, truncated: false };
  }

  const ranked = rankMasterDataByRelevance(items, search, getSearchText);
  const truncated = totalInAccount > maxItems;
  const selected = truncated ? ranked.slice(0, maxItems) : ranked;

  return { items: selected, totalInAccount, truncated };
}

function rankMasterDataByRelevance<T>(
  items: T[],
  search: string | undefined,
  getSearchText: (item: T) => string
): T[] {
  if (!search?.trim()) {
    return items;
  }

  return items
    .map((item) => ({ item, score: scoreMasterDataItem(item, search, getSearchText) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

function scoreMasterDataItem<T>(item: T, search: string, getSearchText: (item: T) => string): number {
  const query = normalizeSearchText(search);
  if (!query) {
    return 0;
  }
  return scoreTypeaheadItem(getSearchText(item), query, query.split(/\s+/).filter(Boolean));
}

function sharedPrefixLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) {
    i += 1;
  }
  return i;
}
