export type ClaudeModelTier = "budget" | "balanced" | "premium";

export interface ClaudeModelOption {
  id: string;
  label: string;
  description: string;
  /** USD per million input tokens (approximate, Anthropic list pricing) */
  inputPricePerMillion: number;
  /** USD per million output tokens */
  outputPricePerMillion: number;
  tier: ClaudeModelTier;
  recommended?: boolean;
}

/** Approximate Anthropic API list pricing — check console.anthropic.com for current rates. */
export const CLAUDE_MODELS: ClaudeModelOption[] = [
  {
    id: "claude-haiku-4-5-20251001",
    label: "Haiku 4.5",
    description:
      "Fastest and cheapest. Best for simple invoices or when you want lower API cost.",
    inputPricePerMillion: 1,
    outputPricePerMillion: 5,
    tier: "budget",
  },
  {
    id: "claude-sonnet-4-6",
    label: "Sonnet 4.6",
    description:
      "Recommended default. Strong document analysis, product matching, and tool use.",
    inputPricePerMillion: 3,
    outputPricePerMillion: 15,
    tier: "balanced",
    recommended: true,
  },
  {
    id: "claude-sonnet-4-5-20250929",
    label: "Sonnet 4.5",
    description: "Previous-generation Sonnet. Slightly lower cost than 4.6 in some cases.",
    inputPricePerMillion: 3,
    outputPricePerMillion: 15,
    tier: "balanced",
  },
  {
    id: "claude-opus-4-6",
    label: "Opus 4.6",
    description: "Highest reasoning quality for messy or ambiguous documents.",
    inputPricePerMillion: 5,
    outputPricePerMillion: 25,
    tier: "premium",
  },
  {
    id: "claude-opus-4-8",
    label: "Opus 4.8",
    description: "Top-tier model. Use when accuracy on complex documents is worth the cost.",
    inputPricePerMillion: 5,
    outputPricePerMillion: 25,
    tier: "premium",
  },
];

export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-4-6";

export const CLAUDE_MODEL_IDS = new Set(CLAUDE_MODELS.map((model) => model.id));

export function getClaudeModelOption(modelId: string): ClaudeModelOption | undefined {
  return CLAUDE_MODELS.find((model) => model.id === modelId);
}

export function formatModelPricing(model: ClaudeModelOption): string {
  return `$${model.inputPricePerMillion}/$${model.outputPricePerMillion} per 1M tokens (in/out)`;
}

export function resolveClaudeModel(requested?: string): string {
  const candidate =
    requested?.trim() || process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;

  if (CLAUDE_MODEL_IDS.has(candidate)) {
    return candidate;
  }

  return DEFAULT_CLAUDE_MODEL;
}
