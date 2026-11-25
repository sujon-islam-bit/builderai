"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

/**
 * Projects (n8n-style spaces). Every user owns a Personal space (items with
 * projectId = null) plus ONE default project, "My project", which is created
 * on first use. Creating additional projects is a paid-plan feature, exactly
 * like n8n — the default project itself fully works.
 */

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
}

/** The user's default project, creating it ("My project") when missing. */
export async function ensureDefaultProject(userId: string) {
  const existing = await prisma.project.findFirst({
    where: { userId, isDefault: true },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;
  return prisma.project.create({
    data: { userId, name: "My project", isDefault: true },
  });
}

/** All of the signed-in user's projects (the default one first). */
export async function listProjects(): Promise<ProjectSummary[]> {
  const user = await requireUser();
  await ensureDefaultProject(user.id);
  const rows = await prisma.project.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true, description: true, isDefault: true },
  });
  return rows;
}

/** One project, only if it belongs to the signed-in user. */
export async function getProject(projectId: string): Promise<ProjectSummary | null> {
  const user = await requireUser();
  const row = await prisma.project.findFirst({
    where: { id: projectId, userId: user.id },
    select: { id: true, name: true, description: true, isDefault: true },
  });
  return row;
}

const projectMetaSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(500).default(""),
});

export async function updateProject(
  projectId: string,
  input: { name: string; description?: string },
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = projectMetaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { count } = await prisma.project.updateMany({
    where: { id: projectId, userId: user.id },
    data: parsed.data,
  });
  if (count === 0) return { ok: false, error: "Project not found" };
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/**
 * Delete a project: its workflows and credentials move back to Personal
 * first (the FK also nulls them, but moving first keeps it explicit).
 * Deleting the default project is allowed — a fresh empty "My project" is
 * created on next use, since every account keeps one project.
 */
export async function deleteProject(projectId: string): Promise<ActionResult> {
  const user = await requireUser();
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: user.id },
    select: { id: true, isDefault: true },
  });
  if (!project) return { ok: false, error: "Project not found" };
  await prisma.$transaction([
    prisma.agent.updateMany({ where: { projectId, userId: user.id }, data: { projectId: null } }),
    prisma.credential.updateMany({ where: { projectId, userId: user.id }, data: { projectId: null } }),
    prisma.project.delete({ where: { id: projectId } }),
  ]);
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/** Move a workflow to Personal (null) or to one of the user's projects. */
export async function moveAgent(agentId: string, projectId: string | null): Promise<ActionResult> {
  const user = await requireUser();
  if (projectId !== null) {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true } });
    if (!project) return { ok: false, error: "Project not found" };
  }
  const { count } = await prisma.agent.updateMany({
    where: { id: agentId, userId: user.id },
    data: { projectId },
  });
  if (count === 0) return { ok: false, error: "Workflow not found" };
  revalidatePath("/personal");
  return { ok: true, data: undefined };
}

/** Move a credential to Personal (null) or to one of the user's projects. */
export async function moveCredential(credentialId: string, projectId: string | null): Promise<ActionResult> {
  const user = await requireUser();
  if (projectId !== null) {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true } });
    if (!project) return { ok: false, error: "Project not found" };
  }
  const { count } = await prisma.credential.updateMany({
    where: { id: credentialId, userId: user.id },
    data: { projectId },
  });
  if (count === 0) return { ok: false, error: "Credential not found" };
  revalidatePath("/personal/credentials");
  return { ok: true, data: undefined };
}
