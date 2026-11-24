/**
 * Claude models offered in the agent configuration panel.
 *
 * Notes on the current Claude API (late 2026) that shape the settings we expose:
 * - Thinking is adaptive on every model listed here; `effort` (low → max) is the
 *   knob that controls depth, latency and cost.
 * - `temperature` / `top_p` / `top_k` are rejected by these models, so the
 *   builder exposes Effort instead of Temperature.
 * - Opus / Sonnet / Fable support server-side refusal fallbacks
 *   (`fallbacks: "default"`); Haiku does not.
 */
export const CLAUDE_MODELS = [
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    description: "Default. Frontier intelligence for agents and coding.",
    tier: "Recommended",
    supportsFallback: true,
    webSearchTool: "web_search_20260209",
  },
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    description: "Fast and capable for everyday agent work.",
    tier: "Balanced",
    supportsFallback: true,
    webSearchTool: "web_search_20260209",
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    description: "Fastest and cheapest. Great for routing and simple tasks.",
    tier: "Fast",
    supportsFallback: false,
    webSearchTool: "web_search_20250305",
  },
  {
    id: "claude-fable-5-1",
    label: "Claude Fable 5.1",
    description: "Most capable model for the hardest long-horizon work. Premium pricing.",
    tier: "Premium",
    supportsFallback: true,
    webSearchTool: "web_search_20250305",
  },
] as const;

export type ClaudeModelId = (typeof CLAUDE_MODELS)[number]["id"];

export const DEFAULT_MODEL: ClaudeModelId = "claude-opus-5-5";

export function getModelInfo(id: string) {
  return CLAUDE_MODELS.find((m) => m.id === id) ?? CLAUDE_MODELS[0];
}

/** Effort replaces temperature on current Claude models. */
export const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;
export type EffortLevel = (typeof EFFORT_LEVELS)[number];

export const EFFORT_DESCRIPTIONS: Record<EffortLevel, string> = {
  low: "Quickest, cheapest replies. Good for chat and routing.",
  medium: "Balanced depth and speed.",
  high: "Thorough reasoning. Good default for tool-using agents.",
  xhigh: "Deep reasoning for complex, multi-step tasks.",
  max: "Maximum effort when correctness matters most.",
};
