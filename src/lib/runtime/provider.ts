import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { getAdminSettingsCached } from "@/lib/admin/settings";
import { getAnthropicClient } from "./anthropic";
import { createOpenAiCompatClient } from "./openai-compat";

/**
 * The one-setting AI provider swap (Admin → Settings → AI provider).
 *
 * - claude → the real Anthropic SDK client (ANTHROPIC_API_KEY env).
 * - gemini → Gemini's OpenAI-compatible endpoint; key from the admin panel
 *   first, GEMINI_API_KEY env as fallback.
 * - openai → OpenAI's API, same adapter; key from the panel first,
 *   OPENAI_API_KEY env as fallback.
 *
 * The model for the compat providers is the Settings model field — the
 * per-agent Claude model choice only applies to the Claude provider.
 */
export async function getAiClient(): Promise<Anthropic> {
  const settings = await getAdminSettingsCached();
  if (settings.provider === "openai") {
    return createOpenAiCompatClient({
      label: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      apiKey: settings.apiKeys.openai ?? process.env.OPENAI_API_KEY ?? "",
      model: settings.model,
      envName: "OPENAI_API_KEY",
    });
  }
  if (settings.provider === "gemini") {
    return createOpenAiCompatClient({
      label: "Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: settings.apiKeys.gemini ?? process.env.GEMINI_API_KEY ?? "",
      model: settings.model || "gemini-3.8-flash",
      envName: "GEMINI_API_KEY",
    });
  }
  return getAnthropicClient();
}
