import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Everything the owner admin panel controls, stored in the `admin_setting`
 * table (one row per top-level key, JSON value). Defaults below are the
 * course build's behaviour, so an empty table changes nothing.
 */

export interface ToolGate {
  enabled: boolean;
  free: boolean;
  pro: boolean;
}

export interface AdminSettings {
  /** The one-setting AI provider swap (Settings page). */
  provider: "gemini" | "claude" | "openai";
  model: string;
  /**
   * Provider API keys saved from the Settings page (owner only). The runtime
   * prefers these over the server environment variables. Never sent to the
   * browser — the settings page strips them and shows only a masked hint.
   */
  apiKeys: Partial<Record<"gemini" | "claude" | "openai", string>>;
  siteName: string;
  maintenanceMode: boolean;
  emailSignIn: boolean;
  googleSignIn: boolean;
  openSignups: boolean;
  announcement: string;
  /** Per-tool gates from the Tools & limits page, keyed by tool id. */
  tools: Record<string, ToolGate>;
  limits: {
    maxAgentsFree: number;
    maxAgentsPro: number;
    maxNodesPerAgent: number;
    runsPerMinute: number;
    httpTimeoutS: number;
    maxToolCallsPerRun: number;
  };
  /** Extra hostnames the HTTP tool must never reach (Moderation page). */
  blockedDomains: string[];
  abuse: {
    blockDisposableEmails: boolean;
    autoSuspendOnAbuse: boolean;
    requireEmailVerification: boolean;
  };
  /** Template ids the owner unpublished (Agents & templates page). */
  unpublishedTemplates: string[];
  /** Owner-created templates (Agents & templates → New template). */
  customTemplates: CustomTemplate[];
  /** Plan credit allowances (Plans & credits page; read by billing). */
  planCredits: { free: number; pro: number };
  /** Extra plan tiers created on the Plans page (sold once Paddle lands). */
  customPlans: { name: string; price: number; credits: number }[];
  /** Moderation flag ids the owner dismissed. */
  dismissedFlags: string[];
}

export interface CustomTemplate {
  id: string;
  name: string;
  description: string;
  /** A full AgentGraph JSON, copied from the source agent. */
  graph: unknown;
}

export const DEFAULT_SETTINGS: AdminSettings = {
  provider: "gemini",
  // On 2026-11-24 evening the full Flash models (3.8, 3.5) kept answering
  // 503 "high demand" on the free tier while the Lite model answered at
  // once, so Lite is the starting default; the owner can switch this in
  // Admin → Settings at any time.
  model: "gemini-3.5-flash-lite",
  apiKeys: {},
  siteName: "BuilderAI",
  maintenanceMode: false,
  emailSignIn: true,
  googleSignIn: true,
  openSignups: true,
  announcement: "",
  tools: {
    calculator: { enabled: true, free: true, pro: true },
    web_search: { enabled: true, free: false, pro: true },
    http_request: { enabled: true, free: false, pro: true },
    weather: { enabled: true, free: true, pro: true },
    current_time: { enabled: true, free: true, pro: true },
  },
  limits: {
    maxAgentsFree: 3,
    maxAgentsPro: 0,
    // (Pro cap: 0 = no cap)
    maxNodesPerAgent: 50,
    runsPerMinute: 20,
    httpTimeoutS: 20,
    maxToolCallsPerRun: 25,
  },
  blockedDomains: ["localhost", "169.254.169.254"],
  abuse: {
    blockDisposableEmails: true,
    autoSuspendOnAbuse: false,
    requireEmailVerification: true,
  },
  unpublishedTemplates: [],
  customTemplates: [],
  planCredits: { free: 50, pro: 2000 },
  customPlans: [],
  dismissedFlags: [],
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof AdminSettings)[];

export async function getAdminSettings(): Promise<AdminSettings> {
  const rows = await prisma.adminSetting.findMany();
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const key of KEYS) {
    if (stored.has(key)) out[key] = stored.get(key);
  }
  return out as unknown as AdminSettings;
}

export async function saveAdminSettings(patch: Partial<AdminSettings>): Promise<void> {
  const entries = Object.entries(patch).filter(([key]) =>
    (KEYS as string[]).includes(key),
  );
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.adminSetting.upsert({
        where: { key },
        create: { key, value: value as object },
        update: { value: value as object },
      }),
    ),
  );
}

/** Process cache for hot paths (safe-fetch, layouts). Busted on every save. */
let cache: { at: number; settings: AdminSettings } | null = null;

export async function getAdminSettingsCached(): Promise<AdminSettings> {
  // No time-based expiry: Date.now() is an unstable value during prerender
  // (Cache Components). Every admin save busts the cache instead.
  if (cache) return cache.settings;
  const settings = await getAdminSettings();
  cache = { at: 0, settings };
  return settings;
}

export function bustSettingsCache(): void {
  cache = null;
}
