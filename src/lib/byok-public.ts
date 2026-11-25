/** BYOK provider metadata — safe to import from client components. */

export type ByokProvider = "gemini" | "openai" | "claude";

export const BYOK_PROVIDERS: { id: ByokProvider; label: string; defaultModel: string; keyHint: string }[] = [
  { id: "gemini", label: "Google Gemini", defaultModel: "gemini-3.5-flash-lite", keyHint: "AIza…" },
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini", keyHint: "sk-…" },
  { id: "claude", label: "Anthropic Claude", defaultModel: "", keyHint: "sk-ant-…" },
];

export function isByokProvider(value: string): value is ByokProvider {
  return value === "gemini" || value === "openai" || value === "claude";
}
