"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAgentForUser, graphToJson } from "@/lib/agents/data";
import { createDefaultGraph } from "@/lib/agents/defaults";
import { agentGraphSchema, type AgentGraph } from "@/lib/agents/schema";
import { findTemplate } from "@/lib/agents/all-templates";
import { prisma } from "@/lib/prisma";
import { agentLimitError } from "@/lib/billing";
import { requireUser } from "@/lib/session";
import { safeFetch } from "@/lib/tools/server/safe-fetch";
import { ToolInputError } from "@/lib/tools/server/types";
import { snapshotAgentGraph, stableGraphString } from "@/lib/versions";

/**
 * Server Actions for agent CRUD.
 *
 * Every action re-checks the session and ownership itself: Server Actions are
 * public HTTP endpoints, so the UI hiding a button is never enough.
 */

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const agentMetaSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(300).default(""),
});

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input";
}

export async function createAgent(
  input: { name: string; description?: string; projectId?: string | null },
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const limit = await agentLimitError(user.id);
  if (limit) return { ok: false, error: limit };
  const parsed = agentMetaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  let projectId: string | null = null;
  if (input.projectId) {
    const project = await prisma.project.findFirst({
      where: { id: input.projectId, userId: user.id },
      select: { id: true },
    });
    if (!project) return { ok: false, error: "Project not found" };
    projectId = project.id;
  }

  const agent = await prisma.agent.create({
    data: { userId: user.id, ...parsed.data, projectId, graph: graphToJson(createDefaultGraph()) },
  });
  revalidatePath("/dashboard");
  return { ok: true, data: { id: agent.id } };
}

export async function createAgentFromTemplate(templateId: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const limit = await agentLimitError(user.id);
  if (limit) return { ok: false, error: limit };
  const found = await findTemplate(templateId);
  if (!found || !found.published) return { ok: false, error: "Template not found" };
  const template = found.template;

  const agent = await prisma.agent.create({
    data: {
      userId: user.id,
      name: template.name,
      description: template.description,
      templateId: template.id,
      graph: graphToJson(template.build()),
    },
  });
  revalidatePath("/dashboard");
  return { ok: true, data: { id: agent.id } };
}

export async function updateAgentMeta(
  agentId: string,
  input: { name: string; description?: string },
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = agentMetaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const { count } = await prisma.agent.updateMany({ where: { id: agentId, userId: user.id }, data: parsed.data });
  if (count === 0) return { ok: false, error: "Agent not found" };
  revalidatePath("/dashboard");
  revalidatePath(`/agents/${agentId}`);
  return { ok: true, data: undefined };
}

export async function duplicateAgent(agentId: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const limit = await agentLimitError(user.id);
  if (limit) return { ok: false, error: limit };
  const source = await getAgentForUser(user.id, agentId);
  if (!source) return { ok: false, error: "Agent not found" };

  const copy = await prisma.agent.create({
    data: {
      userId: user.id,
      name: `${source.name} (copy)`.slice(0, 80),
      description: source.description,
      templateId: source.templateId,
      projectId: source.projectId,
      kind: source.kind,
      graph: source.graph ?? graphToJson(createDefaultGraph()),
    },
  });
  revalidatePath("/dashboard");
  return { ok: true, data: { id: copy.id } };
}

export async function deleteAgent(agentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await prisma.agent.deleteMany({ where: { id: agentId, userId: user.id } });
  if (count === 0) return { ok: false, error: "Agent not found" };
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

/** Star/unstar a workflow from its card menu (n8n-style Favorite). */
export async function setAgentFavorite(agentId: string, favorite: boolean): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await prisma.agent.updateMany({ where: { id: agentId, userId: user.id }, data: { favorite } });
  if (count === 0) return { ok: false, error: "Agent not found" };
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/** Archive/unarchive a workflow from its card menu: archived ones leave the main list. */
export async function setAgentArchived(agentId: string, archived: boolean): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await prisma.agent.updateMany({ where: { id: agentId, userId: user.id }, data: { archived } });
  if (count === 0) return { ok: false, error: "Agent not found" };
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/** Publish/unpublish a workflow from the editor: automations only fire when published. */
export async function setAgentPublished(agentId: string, published: boolean): Promise<ActionResult> {
  const user = await requireUser();
  const before = await prisma.agent.findFirst({
    where: { id: agentId, userId: user.id },
    select: { published: true, graph: true },
  });
  if (!before) return { ok: false, error: "Agent not found" };
  const { count } = await prisma.agent.updateMany({ where: { id: agentId, userId: user.id }, data: { published } });
  if (count === 0) return { ok: false, error: "Agent not found" };
  // A fresh publish goes on the publish timeline (Version history → Publish Timeline).
  if (published && !before.published) {
    await snapshotAgentGraph(agentId, user.id, before.graph, "publish");
  }
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/** Save the canvas. The graph is re-validated on the server before it is stored. */
export async function saveAgentGraph(agentId: string, graph: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  const user = await requireUser();
  const parsed = agentGraphSchema.safeParse(graph);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `Invalid graph: ${issue?.path.join(".")} ${issue?.message}` };
  }

  const existing = await getAgentForUser(user.id, agentId);
  if (!existing) return { ok: false, error: "Agent not found" };

  // Admin panel cap on nodes per agent.
  try {
    const { getAdminSettingsCached } = await import("@/lib/admin/settings");
    const maxNodes = (await getAdminSettingsCached()).limits.maxNodesPerAgent;
    if (maxNodes > 0 && parsed.data.nodes.length > maxNodes) {
      return { ok: false, error: `This workspace allows at most ${maxNodes} nodes per agent.` };
    }
  } catch {
    // Settings unavailable: no cap.
  }

  // Version history: if this save actually changes the canvas, keep the state it
  // replaces as a restorable version first (n8n does the same).
  if (stableGraphString(existing.graph) !== stableGraphString(parsed.data)) {
    await snapshotAgentGraph(agentId, user.id, existing.graph, "save");
  }

  const updated = await prisma.agent.update({
    where: { id: agentId },
    data: { graph: graphToJson(parsed.data) },
  });
  revalidatePath("/dashboard");
  return { ok: true, data: { updatedAt: updated.updatedAt.toISOString() } };
}

/**
 * Import → From URL: fetch a workflow JSON from a public link and validate it.
 * The caller applies the returned graph on the canvas; saving it afterwards is
 * what stores it (and the pre-import state lands in Version history, so an
 * import is always undoable). Private/loopback addresses are refused.
 */
export async function fetchGraphFromUrl(url: string): Promise<ActionResult<AgentGraph>> {
  await requireUser();
  let target: URL;
  try {
    target = new URL(url.trim());
  } catch {
    return { ok: false, error: "That doesn't look like a valid link." };
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return { ok: false, error: "Only http(s) links work." };
  }
  try {
    const res = await safeFetch(target.toString(), { headers: { accept: "application/json" }, timeoutMs: 15_000 });
    if (!res.ok) return { ok: false, error: `That link answered ${res.status}. Check it and try again.` };
    const text = await res.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, error: "That link didn't return a workflow JSON." };
    }
    const candidate =
      json && typeof json === "object" && "graph" in json ? (json as { graph: unknown }).graph : json;
    const parsed = agentGraphSchema.safeParse(candidate);
    if (!parsed.success) return { ok: false, error: "That JSON isn't a BuilderAI workflow." };
    return { ok: true, data: parsed.data };
  } catch (error) {
    return { ok: false, error: error instanceof ToolInputError ? error.message : "Couldn't fetch that link." };
  }
}
