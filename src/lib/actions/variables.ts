"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

/**
 * Variables (n8n-style): named values the user can reference across all
 * their workflows. Scope is "global" (everywhere), "personal" (the
 * Personal space) or "project" (one project space).
 */

export interface VariableSummary {
  id: string;
  key: string;
  value: string;
  scope: string;
  projectId: string | null;
  projectName: string | null;
  updatedAt: string;
}

const scopeSchema = z.enum(["global", "personal", "project"]);

const createSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, "Give the variable a name.")
    .max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, "Use only letters, numbers, dots, dashes and underscores."),
  value: z.string().max(10_000).default(""),
  scope: scopeSchema.default("personal"),
  projectId: z.string().nullable().optional(),
});

/** All of the signed-in user's variables, newest first. */
export async function listVariables(): Promise<VariableSummary[]> {
  const user = await requireUser();
  const rows = await prisma.variable.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { project: { select: { name: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    value: row.value,
    scope: row.scope,
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createVariable(input: z.input<typeof createSchema>): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the variable details." };
  const { key, value, scope } = parsed.data;

  let projectId: string | null = null;
  if (scope === "project") {
    if (!parsed.data.projectId) return { ok: false, error: "Choose which project this variable belongs to." };
    const project = await prisma.project.findFirst({ where: { id: parsed.data.projectId, userId: user.id }, select: { id: true } });
    if (!project) return { ok: false, error: "That project could not be found." };
    projectId = project.id;
  }

  const clash = await prisma.variable.findFirst({
    where: { userId: user.id, scope, projectId, key },
    select: { id: true },
  });
  if (clash) return { ok: false, error: `A variable named "${key}" already exists in this scope.` };

  const row = await prisma.variable.create({ data: { userId: user.id, key, value, scope, projectId } });
  revalidatePath("/dashboard/variables");
  return { ok: true, data: { id: row.id } };
}

export async function updateVariable(input: { id: string; value: string }): Promise<ActionResult> {
  const user = await requireUser();
  const value = z.string().max(10_000).safeParse(input.value);
  if (!value.success) return { ok: false, error: "That value is too long." };
  const result = await prisma.variable.updateMany({
    where: { id: input.id, userId: user.id },
    data: { value: value.data },
  });
  if (result.count === 0) return { ok: false, error: "That variable could not be found." };
  revalidatePath("/dashboard/variables");
  return { ok: true, data: undefined };
}

export async function deleteVariable(input: { id: string }): Promise<ActionResult> {
  const user = await requireUser();
  const result = await prisma.variable.deleteMany({ where: { id: input.id, userId: user.id } });
  if (result.count === 0) return { ok: false, error: "That variable could not be found." };
  revalidatePath("/dashboard/variables");
  return { ok: true, data: undefined };
}
