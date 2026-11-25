import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parseRunSteps, type RunStatus, type RunStep } from "@/lib/runs/steps";
import { addDays, dayIn } from "@/lib/time-zone";

/**
 * Reads for the Executions and Insights pages. Every query is scoped to one user.
 */

export const RUNS_PAGE_SIZE = 20;
export const STATUS_FILTERS = ["success", "error", "stopped", "running", "waiting"] as const;
export const INSIGHT_RANGES = [7, 30, 90] as const;

/** A run still "running" well past the 5-minute run limit was cut off (server restart, crash). */
const STALE_RUN_MS = 6 * 60 * 1000;

export type RunDisplayStatus = RunStatus | "interrupted" | "waiting";

export function displayStatus(status: string, startedAt: Date): RunDisplayStatus {
  if (status === "running") return Date.now() - startedAt.getTime() > STALE_RUN_MS ? "interrupted" : "running";
  // A run paused at a Human Approval step waits as long as it takes — it is
  // never "stale", and it has not failed.
  if (status === "waiting") return "waiting";
  return status === "success" || status === "stopped" ? status : "error";
}

export interface RunListItem {
  id: string;
  agentId: string | null;
  agentName: string;
  trigger: string;
  status: RunDisplayStatus;
  input: string;
  error: string | null;
  tokens: number;
  creditsUsed: number;
  startedAt: string;
  durationMs: number | null;
}

export async function listRuns(
  userId: string,
  filter: { agentId?: string; agentIds?: string[]; status?: string; page?: number; from?: string; to?: string; take?: number },
): Promise<{ runs: RunListItem[]; total: number; page: number; pages: number }> {
  const where: Prisma.RunWhereInput = { userId };
  if (filter.agentId) where.agentId = filter.agentId;
  if (filter.agentIds) where.agentId = { in: filter.agentIds };
  if (filter.status && (STATUS_FILTERS as readonly string[]).includes(filter.status)) where.status = filter.status;
  const from = filter.from ? new Date(filter.from) : null;
  const to = filter.to ? new Date(filter.to) : null;
  if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
    where.startedAt = {
      ...(from && !Number.isNaN(from.getTime()) ? { gte: from } : {}),
      ...(to && !Number.isNaN(to.getTime()) ? { lte: to } : {}),
    };
  }
  const pageSize = filter.take ?? RUNS_PAGE_SIZE;

  const total = await prisma.run.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, filter.page ?? 1), pages);
  const rows = await prisma.run.findMany({
    where,
    orderBy: { startedAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      agentId: true,
      agentName: true,
      status: true,
      trigger: true,
      input: true,
      error: true,
      inputTokens: true,
      outputTokens: true,
      creditsUsed: true,
      startedAt: true,
      durationMs: true,
    },
  });

  return {
    total,
    page,
    pages,
    runs: rows.map((row) => ({
      id: row.id,
      agentId: row.agentId,
      agentName: row.agentName,
      trigger: row.trigger,
      status: displayStatus(row.status, row.startedAt),
      input: row.input.slice(0, 200),
      error: row.error,
      tokens: row.inputTokens + row.outputTokens,
      creditsUsed: row.creditsUsed,
      startedAt: row.startedAt.toISOString(),
      durationMs: row.durationMs,
    })),
  };
}

export interface RunDetail extends RunListItem {
  input: string;
  output: string;
  steps: RunStep[];
  inputTokens: number;
  outputTokens: number;
  finishedAt: string | null;
  /** Set only while the chat still exists */
  conversationId: string | null;
  /** False once the agent was deleted */
  agentExists: boolean;
}

export async function getRun(userId: string, runId: string): Promise<RunDetail | null> {
  const row = await prisma.run.findFirst({ where: { id: runId, userId } });
  if (!row) return null;
  const chat = row.conversationId
    ? await prisma.conversation.findFirst({ where: { id: row.conversationId, userId } })
    : null;
  return {
    id: row.id,
    agentId: row.agentId,
    agentName: row.agentName,
    agentExists: row.agentId !== null,
    trigger: row.trigger,
    status: displayStatus(row.status, row.startedAt),
    input: row.input,
    output: row.output,
    error: row.error,
    steps: parseRunSteps(row.steps),
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    tokens: row.inputTokens + row.outputTokens,
    creditsUsed: row.creditsUsed,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    durationMs: row.durationMs,
    conversationId: chat?.id ?? null,
  };
}

export async function listAgentOptions(userId: string) {
  const agents = await prisma.agent.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return agents.map((agent) => ({ id: agent.id, name: agent.name }));
}

// ── Insights ───────────────────────────────────────────────

export interface Insights {
  days: number;
  /** The zone the days are counted in (the viewer's, or UTC) */
  timeZone: string;
  totals: {
    runs: number;
    success: number;
    errors: number;
    stopped: number;
    medianMs: number;
    inputTokens: number;
    outputTokens: number;
    credits: number;
  };
  /** Runs in the period before this one, for the "vs. previous" comparison */
  previousRuns: number;
  /** One entry per calendar day in `timeZone`, oldest first, including empty days */
  perDay: { day: string; success: number; errors: number; other: number }[];
  topAgents: { agentId: string | null; name: string; runs: number; errors: number; avgMs: number; tokens: number }[];
  topTools: { name: string; calls: number; errors: number }[];
}

/**
 * Totals, runs per day, top agents and top tools for the last `days` days.
 * Days are calendar days in `timeZone`, today included.
 */
export async function getInsights(userId: string, days: number, timeZone = "UTC"): Promise<Insights> {
  try {
    return await readInsights(userId, days, timeZone);
  } catch (error) {
    // A zone the browser knows but Postgres doesn't: count UTC days instead.
    if (timeZone !== "UTC" && String(error).includes("time zone")) return readInsights(userId, days, "UTC");
    throw error;
  }
}

async function readInsights(userId: string, days: number, timeZone: string): Promise<Insights> {
  const today = dayIn(new Date(), timeZone);
  const firstDay = addDays(today, -(days - 1));
  const previousFirstDay = addDays(firstDay, -days);

  // "startedAt" holds UTC wall time (timestamp without time zone). `startOf`
  // turns the start of a day in the viewer's zone into that form, so the
  // (userId, startedAt) index still serves the range; `localDay` goes the other
  // way to group runs by the viewer's calendar day.
  const zone = Prisma.sql`${timeZone}::text`;
  const startOf = (day: string) => Prisma.sql`(( ${day}::date)::timestamp AT TIME ZONE ${zone} ) AT TIME ZONE 'UTC'`;
  const since = startOf(firstDay);
  const localDay = Prisma.sql`to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone}, 'YYYY-MM-DD')`;

  // Counts are cast to int: Postgres returns bigint for count(), which would arrive as
  // BigInt.
  const [totalsRows, perDayRows, topAgents, topTools, previousRows] = await Promise.all([
    prisma.$queryRaw<Insights["totals"][]>`
      SELECT
        count(*)::int AS "runs",
        count(*) FILTER (WHERE "status" = 'success')::int AS "success",
        count(*) FILTER (WHERE "status" = 'error')::int AS "errors",
        count(*) FILTER (WHERE "status" = 'stopped')::int AS "stopped",
        coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY "durationMs"), 0)::int AS "medianMs",
        coalesce(sum("inputTokens"), 0)::int AS "inputTokens",
        coalesce(sum("outputTokens"), 0)::int AS "outputTokens",
        coalesce(sum("creditsUsed"), 0)::int AS "credits"
      FROM "run"
      WHERE "userId" = ${userId} AND "startedAt" >= ${since}`,
    prisma.$queryRaw<{ day: string; success: number; errors: number; other: number }[]>`
      SELECT
        ${localDay} AS "day",
        count(*) FILTER (WHERE "status" = 'success')::int AS "success",
        count(*) FILTER (WHERE "status" = 'error')::int AS "errors",
        count(*) FILTER (WHERE "status" NOT IN ('success', 'error'))::int AS "other"
      FROM "run"
      WHERE "userId" = ${userId} AND "startedAt" >= ${since}
      GROUP BY 1
      ORDER BY 1`,
    // Grouped by agent id; a deleted agent's runs (id cleared) are grouped by their saved name.
    prisma.$queryRaw<Insights["topAgents"]>`
      SELECT
        r."agentId",
        coalesce(max(a."name"), max(r."agentName")) AS "name",
        count(*)::int AS "runs",
        count(*) FILTER (WHERE r."status" = 'error')::int AS "errors",
        coalesce(avg(r."durationMs"), 0)::int AS "avgMs",
        coalesce(sum(r."inputTokens" + r."outputTokens"), 0)::int AS "tokens"
      FROM "run" r
      LEFT JOIN "agent" a ON a."id" = r."agentId"
      WHERE r."userId" = ${userId} AND r."startedAt" >= ${since}
      GROUP BY r."agentId", CASE WHEN r."agentId" IS NULL THEN r."agentName" END
      ORDER BY "runs" DESC
      LIMIT 6`,
    // Tool calls live inside each run's JSON steps: unpack them with jsonb_array_elements.
    prisma.$queryRaw<Insights["topTools"]>`
      SELECT
        t ->> 'name' AS "name",
        count(*)::int AS "calls",
        count(*) FILTER (WHERE t ->> 'status' = 'error')::int AS "errors"
      FROM "run" r
      CROSS JOIN LATERAL jsonb_array_elements(r."steps") AS s
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(s -> 'tools', '[]'::jsonb)) AS t
      WHERE r."userId" = ${userId} AND r."startedAt" >= ${since}
      GROUP BY 1
      ORDER BY "calls" DESC
      LIMIT 6`,
    prisma.$queryRaw<{ runs: number }[]>`
      SELECT count(*)::int AS "runs"
      FROM "run"
      WHERE "userId" = ${userId} AND "startedAt" >= ${startOf(previousFirstDay)} AND "startedAt" < ${since}`,
  ]);

  const byDay = new Map(perDayRows.map((row) => [row.day, row]));
  const perDay = Array.from({ length: days }, (_, index) => {
    const day = addDays(firstDay, index);
    const row = byDay.get(day);
    return { day, success: row?.success ?? 0, errors: row?.errors ?? 0, other: row?.other ?? 0 };
  });

  return {
    days,
    timeZone,
    totals: totalsRows[0] ?? {
      runs: 0,
      success: 0,
      errors: 0,
      stopped: 0,
      medianMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      credits: 0,
    },
    previousRuns: previousRows[0]?.runs ?? 0,
    perDay,
    topAgents,
    topTools,
  };
}
