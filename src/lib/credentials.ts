import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/byok";
import { prisma } from "@/lib/prisma";

/**
 * Connected accounts (n8n-style credentials). A user connects an external
 * account once (Google OAuth for Gmail); workflow nodes then act through
 * it. Tokens are AES-GCM encrypted at rest and never leave the server —
 * the client only ever sees the credential's name, type and email.
 */

export interface GmailTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
  scope: string;
}

export function googleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri(): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/api/credentials/google/callback`;
}

export const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
];

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function tokenRequest(params: Record<string, string>): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
}> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...params,
    }),
  });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !json || typeof json.access_token !== "string") {
    throw new Error("Google sign-in failed. Please try connecting again.");
  }
  return json as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
}

export async function exchangeGoogleCode(code: string): Promise<GmailTokens> {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: googleRedirectUri() });
  if (!t.refresh_token) throw new Error("Google did not return a refresh token. Please try connecting again.");
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: Date.now() + t.expires_in * 1000,
    scope: t.scope,
  };
}

export async function gmailProfileEmail(accessToken: string): Promise<string | null> {
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as { emailAddress?: string } | null;
  return json?.emailAddress ?? null;
}

export async function saveGmailCredential(userId: string, tokens: GmailTokens, email: string | null, projectId?: string | null) {
  return prisma.credential.create({
    data: {
      userId,
      type: "gmail",
      name: email ?? "Gmail account",
      email,
      projectId: projectId ?? null,
      data: encryptSecret(JSON.stringify(tokens)),
    },
  });
}

/**
 * A valid access token for one of the user's Gmail credentials, refreshing
 * (and persisting) it when expired. Throws a plain-language error when the
 * credential is missing or Google rejects the refresh.
 */
export async function getGmailAccessToken(userId: string, credentialId: string): Promise<{ token: string; email: string | null }> {
  const row = await prisma.credential.findFirst({ where: { id: credentialId, userId, type: "gmail" } });
  if (!row) throw new Error("The Gmail account for this step is not connected. Open the step and choose a connected Gmail account.");
  const stored = decryptSecret(row.data);
  if (!stored) throw new Error("This Gmail connection is damaged. Please reconnect the account.");
  let tokens: GmailTokens;
  try {
    tokens = JSON.parse(stored) as GmailTokens;
  } catch {
    throw new Error("This Gmail connection is damaged. Please reconnect the account.");
  }
  if (tokens.expiresAt > Date.now() + 60_000) return { token: tokens.accessToken, email: row.email };
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refreshToken });
  tokens = {
    ...tokens,
    accessToken: t.access_token,
    expiresAt: Date.now() + t.expires_in * 1000,
  };
  await prisma.credential.update({ where: { id: row.id }, data: { data: encryptSecret(JSON.stringify(tokens)) } });
  return { token: tokens.accessToken, email: row.email };
}

/** Minimal Gmail API wrapper: JSON in/out, plain-language errors. */
export async function gmailApi<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok) {
    const detail = json?.error?.message ? `: ${json.error.message}` : "";
    throw new Error(`Gmail request failed (${res.status})${detail}`);
  }
  return json as T;
}
