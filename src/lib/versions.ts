import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** How many snapshots we keep per workflow (n8n keeps 5 days; we keep the latest 50). */
export const MAX_VERSIONS_PER_AGENT = 50;

/** JSON stringify with sorted object keys, so two equal graphs compare equal
 *  no matter what order their keys were stored in. */
export function stableGraphString(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableGraphString).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableGraphString(v)}`).join(",")}}`;
}

/**
 * Store a snapshot of a workflow's graph and prune to the newest
 * MAX_VERSIONS_PER_AGENT. kind "save" = the state a save is about to replace;
 * kind "publish" = the state that went live (the publish timeline).
 */
export async function snapshotAgentGraph(
  agentId: string,
  userId: string,
  graph: unknown,
  kind: "save" | "publish",
): Promise<void> {
  await prisma.agentVersion.create({
    data: { agentId, userId, graph: graph as Prisma.InputJsonValue, kind },
  });
  const stale = await prisma.agentVersion.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    skip: MAX_VERSIONS_PER_AGENT,
    select: { id: true },
  });
  if (stale.length) {
    await prisma.agentVersion.deleteMany({ where: { id: { in: stale.map((v) => v.id) } } });
  }
}

/** The short label n8n-style version rows show, e.g. "Version 3f9a1c2e". */
export function versionLabel(versionId: string): string {
  return `Version ${versionId.slice(-8)}`;
}
