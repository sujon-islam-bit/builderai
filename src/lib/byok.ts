import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { createOpenAiCompatClient } from "@/lib/runtime/openai-compat";

/**
 * BYOK — "bring your own key" (customization phase, Sujon's decision
 * 2026-11-24: available on the FREE plan too).
 *
 * A user saves their own AI provider key in Settings. While BYOK is on,
 * their runs go through their key and spend NO credits — the token bill is
 * theirs, our cost is zero (the n8n way). The key is AES-256-GCM encrypted
 * at rest (key derived from BETTER_AUTH_SECRET) and is never sent back to
 * the client; the settings page only ever sees a masked hint.
 */

import { BYOK_PROVIDERS, isByokProvider, type ByokProvider } from "@/lib/byok-public";
export { BYOK_PROVIDERS, isByokProvider, type ByokProvider };

function encryptionKey(): Buffer {
  return createHash("sha256").update(process.env.BETTER_AUTH_SECRET ?? "").digest();
}

/** "v1:<iv>:<tag>:<ciphertext>", all base64. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${data.toString("base64")}`;
}

export function decryptSecret(stored: string): string | null {
  try {
    const [version, iv, tag, data] = stored.split(":");
    if (version !== "v1" || !iv || !tag || !data) return null;
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export type ByokConfig = { provider: ByokProvider; model: string; apiKey: string };

/** The user's active BYOK config, or null when BYOK is off or incomplete. */
export async function getByokConfig(userId: string): Promise<ByokConfig | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { byokEnabled: true, byokProvider: true, byokKey: true, byokModel: true },
  });
  if (!user?.byokEnabled || !user.byokProvider || !user.byokKey || !isByokProvider(user.byokProvider)) return null;
  const apiKey = decryptSecret(user.byokKey);
  if (!apiKey) return null;
  const fallback = BYOK_PROVIDERS.find((p) => p.id === user.byokProvider)?.defaultModel ?? "";
  return { provider: user.byokProvider, model: user.byokModel?.trim() || fallback, apiKey };
}

/** An Anthropic-shaped client running on the user's own key, or null. */
export async function getByokClient(userId: string): Promise<Anthropic | null> {
  const config = await getByokConfig(userId);
  if (!config) return null;
  if (config.provider === "claude") return new Anthropic({ apiKey: config.apiKey });
  if (config.provider === "openai") {
    return createOpenAiCompatClient({
      label: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      apiKey: config.apiKey,
      model: config.model,
      envName: "your OpenAI key",
    });
  }
  return createOpenAiCompatClient({
    label: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: config.apiKey,
    model: config.model,
    envName: "your Gemini key",
  });
}

/** What the settings page may see: everything except the key itself. */
export async function getByokInfo(userId: string): Promise<{
  enabled: boolean;
  provider: ByokProvider;
  model: string;
  keyHint: string | null;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { byokEnabled: true, byokProvider: true, byokKey: true, byokModel: true },
  });
  const provider = user?.byokProvider && isByokProvider(user.byokProvider) ? user.byokProvider : "gemini";
  const plain = user?.byokKey ? decryptSecret(user.byokKey) : null;
  return {
    enabled: Boolean(user?.byokEnabled),
    provider,
    model: user?.byokModel ?? "",
    keyHint: plain ? `••••${plain.slice(-4)}` : null,
  };
}
