import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parseRunSteps, type RunStatus, type RunStep } from "@/lib/runs/steps";

/**
 * Reads for the Executions and Insights pages. Every query is scoped to one user.
 */

export const RUNS_PAGE_SIZE = 20;
export const STATUS_FILTERS = ["success", "error", "stopped", "running"] as const;

/** A run still "running" well past the 5-minute run limit was cut off (server restart, crash). */
const STALE_RUN_MS = 6 * 60 * 1000;

export type RunDisplayStatus = RunStatus | "interrupted";

export function displayStatus(status: string, startedAt: Date): RunDisplayStatus {
  if (status === "running") return Date.now() - startedAt.getTime() > STALE_RUN_MS ? "interrupted" : "running";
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
  filter: { agentId?: string; status?: string; page?: number },
): Promise<{ runs: RunListItem[]; total: number; page: number; pages: number }> {
  const where: Prisma.RunWhereInput = { userId };
  if (filter.agentId) where.agentId = filter.agentId;
  if (filter.status && (STATUS_FILTERS as readonly string[]).includes(filter.status)) where.status = filter.status;

  const total = await prisma.run.count({ where });
  const pages = Math.max(1, Math.ceil(total / RUNS_PAGE_SIZE));
  const page = Math.min(Math.max(1, filter.page ?? 1), pages);
  const rows = await prisma.run.findMany({
    where,
    orderBy: { startedAt: "desc" },
    skip: (page - 1) * RUNS_PAGE_SIZE,
    take: RUNS_PAGE_SIZE,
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
