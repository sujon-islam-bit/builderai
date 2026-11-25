"use server";

import { revalidatePath } from "next/cache";
import { getAgentForUser, graphToJson } from "@/lib/agents/data";
import { parseAgentGraph } from "@/lib/agents/schema";
import { agentLimitError } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { snapshotAgentGraph, versionLabel } from "@/lib/versions";
import type { ActionResult } from "./agents";

export interface VersionSummary {
  id: string;
  label: string;
  kind: string;
  createdAt: string;
}

async function ownedVersion(userId: string, agentId: string, versionId: string) {
  const agent = await getAgentForUser(userId, agentId);
  if (!agent) return null;
  const version = await prisma.agentVersion.findFirst({ where: { id: versionId, agentId } });
  if (!version) return null;
  return { agent, version };
}

/** All saved versions of a workflow, newest first (the Version history list). */
export async function listAgentVersions(agentId: string): Promise<ActionResult<{ versions: VersionSummary[] }>> {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent) return { ok: false, error: "Agent not found" };
  const rows = await prisma.agentVersion.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, createdAt: true },
  });
  return {
    ok: true,
    data: {
      versions: rows.map((v) => ({ id: v.id, label: versionLabel(v.id), kind: v.kind, createdAt: v.createdAt.toISOString() })),
    },
  };
}

/** The stored graph of one version (the Download action fetches it this way). */
export async function getAgentVersionGraph(
  agentId: string,
  versionId: string,
): Promise<ActionResult<{ graph: unknown }>> {
  const user = await requireUser();
  const found = await ownedVersion(user.id, agentId, versionId);
  if (!found) return { ok: false, error: "Version not found" };
  return { ok: true, data: { graph: found.version.graph } };
}

/**
 * Restore a version as the workflow's current canvas. Like n8n there is no
 * confirmation step — but the state being replaced is itself snapshotted
 * first, so a restore can always be undone from the same list.
 */
export async function restoreAgentVersion(agentId: string, versionId: string): Promise<ActionResult> {
  const user = await requireUser();
  const found = await ownedVersion(user.id, agentId, versionId);
  if (!found) return { ok: false, error: "Version not found" };
  const graph = parseAgentGraph(found.version.graph);
  if (!graph) return { ok: false, error: "That version can't be restored — its data is unreadable." };

  await snapshotAgentGraph(agentId, user.id, found.agent.graph, "save");
  await prisma.agent.update({ where: { id: agentId }, data: { graph: graphToJson(graph) } });
  revalidatePath(`/agents/${agentId}`);
  revalidatePath(`/agents/${agentId}/history`);
  return { ok: true, data: undefined };
}

/** Make a version the live one: restore it, publish, and log the publish. */
export async function publishAgentVersion(agentId: string, versionId: string): Promise<ActionResult> {
  const user = await requireUser();
  const found = await ownedVersion(user.id, agentId, versionId);
  if (!found) return { ok: false, error: "Version not found" };
  const graph = parseAgentGraph(found.version.graph);
  if (!graph) return { ok: false, error: "That version can't be published — its data is unreadable." };

  await snapshotAgentGraph(agentId, user.id, found.agent.graph, "save");
  await prisma.agent.update({ where: { id: agentId }, data: { graph: graphToJson(graph), published: true } });
  await snapshotAgentGraph(agentId, user.id, graph, "publish");
  revalidatePath(`/agents/${agentId}`);
  revalidatePath(`/agents/${agentId}/history`);
  return { ok: true, data: undefined };
}

/** Clone a version into a brand-new workflow (n8n's "Clone to new workflow"). */
export async function cloneAgentVersion(
  agentId: string,
  versionId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const limit = await agentLimitError(user.id);
  if (limit) return { ok: false, error: limit };
  const found = await ownedVersion(user.id, agentId, versionId);
  if (!found) return { ok: false, error: "Version not found" };
  const graph = parseAgentGraph(found.version.graph);
  if (!graph) return { ok: false, error: "That version can't be cloned — its data is unreadable." };

  const copy = await prisma.agent.create({
    data: {
      userId: user.id,
      name: `${found.agent.name} (copy)`.slice(0, 80),
      description: found.agent.description,
      projectId: found.agent.projectId,
      graph: graphToJson(graph),
    },
  });
  revalidatePath("/dashboard");
  return { ok: true, data: { id: copy.id } };
}
