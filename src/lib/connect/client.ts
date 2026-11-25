import "server-only";

import { decryptSecret } from "@/lib/byok";
import { prisma } from "@/lib/prisma";

/**
 * Client for the separate BuilderAI Connect service (../connect — Sujon's
 * own small Nango, its own codebase and database). BuilderAI never holds
 * app tokens: users connect accounts on the connect service, and workflow
 * nodes call the service's /api/proxy, which makes the real API call with
 * the stored token and mirrors the answer back.
 *
 * Everything here is env-gated: without CONNECT_SERVICE_URL and
 * CONNECT_API_KEY the feature is simply off — the UI shows an honest
 * "not available yet" state and nodes refuse with a plain message.
 */

export function connectServiceUrl(): string | null {
  const url = process.env.CONNECT_SERVICE_URL?.trim().replace(/\/$/, "");
  return url ? url : null;
}

export function isConnectConfigured(): boolean {
  return Boolean(connectServiceUrl() && process.env.CONNECT_API_KEY?.trim());
}

/** This app's public base URL (where the connect service sends users back). */
export function appBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return base.replace(/\/$/, "");
}

/**
 * The link a user clicks to connect an account: the connect service takes
 * them through the provider's sign-in and returns them to `returnUrl` with
 * ?status=connected&provider=<id>&connection=<id> appended.
 */
export function buildConnectUrl(provider: string, externalUserId: string, returnUrl: string): string {
  const base = connectServiceUrl();
  if (!base || !isConnectConfigured()) {
    throw new Error("The connect service is not switched on for this workspace yet.");
  }
  const params = new URLSearchParams({ user: externalUserId, return_url: returnUrl });
  return `${base}/connect/${provider}?${params.toString()}`;
}

export interface ProxyResult {
  /** The upstream API's HTTP status (mirrored by the connect service). */
  status: number;
  /** The upstream response body (parsed JSON when it was JSON). */
  data: unknown;
}

/**
 * One API call through a saved connection. `path` is a full URL under the
 * provider's API base. Throws a plain-language error when the service is
 * not configured, cannot be reached, or rejects the call itself (wrong
 * key, unknown connection, unusable tokens) — upstream API errors come
 * back as a normal { status, data } result for the caller to present.
 */
export async function proxyCall(input: {
  connectionId: string;
  method: string;
  path: string;
  body?: unknown;
}): Promise<ProxyResult> {
  const base = connectServiceUrl();
  const key = process.env.CONNECT_API_KEY?.trim();
  if (!base || !key) {
    throw new Error("The connect service is not switched on for this workspace yet, so this step cannot run.");
  }
  let res: Response;
  try {
    res = await fetch(`${base}/api/proxy`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-connect-key": key },
      body: JSON.stringify({
        connectionId: input.connectionId,
        method: input.method,
        path: input.path,
        ...(input.body !== undefined ? { body: input.body } : {}),
      }),
    });
  } catch {
    throw new Error("The connect service could not be reached. Please try again in a moment.");
  }
  const json = (await res.json().catch(() => null)) as { status?: number; data?: unknown; error?: string } | null;
  if (!res.ok) {
    throw new Error(`The connect service refused the call: ${json?.error ?? `HTTP ${res.status}`}`);
  }
  if (!json || typeof json.status !== "number") {
    throw new Error("The connect service answered in a way this step cannot read. Please try again.");
  }
  return { status: json.status, data: json.data };
}

/** The Credential type saved when a user finishes the Google connect flow. */
export const CONNECT_GOOGLE_CREDENTIAL_TYPE = "connect:google";

export interface ConnectCredentialData {
  viaConnect: true;
  connectionId: string;
}

/**
 * The connect-service connection id behind the user's Google connection,
 * or null when they have not connected one (or the stored row is damaged).
 */
export async function getConnectGoogleConnectionId(userId: string): Promise<string | null> {
  const row = await prisma.credential.findFirst({
    where: { userId, type: CONNECT_GOOGLE_CREDENTIAL_TYPE },
    orderBy: { createdAt: "desc" },
    select: { data: true },
  });
  if (!row) return null;
  const stored = decryptSecret(row.data);
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as Partial<ConnectCredentialData>;
    return typeof parsed.connectionId === "string" && parsed.connectionId ? parsed.connectionId : null;
  } catch {
    return null;
  }
}
