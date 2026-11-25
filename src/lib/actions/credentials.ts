"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { googleOAuthConfigured } from "@/lib/credentials";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

/**
 * Server Actions for connected accounts (credentials). The encrypted token
 * data never leaves the server — clients only see display fields.
 */

export interface CredentialSummary {
  id: string;
  type: string;
  name: string;
  email: string | null;
  description: string | null;
  createdAt: string;
  /** Owning project id; null = Personal space. */
  projectId: string | null;
}

/**
 * The user's credentials. `scope`: undefined = every space, null = Personal
 * only, a project id = that project only.
 */
export async function listCredentials(scope?: string | null): Promise<CredentialSummary[]> {
  const user = await requireUser();
  const rows = await prisma.credential.findMany({
    where: { userId: user.id, ...(scope !== undefined ? { projectId: scope } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, name: true, email: true, description: true, createdAt: true, projectId: true },
  });
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

export async function listGmailCredentials(): Promise<CredentialSummary[]> {
  const all = await listCredentials();
  return all.filter((c) => c.type === "gmail");
}

/** Whether the server can start a Google connection at all. */
export async function googleConnectReady(): Promise<boolean> {
  await requireUser();
  return googleOAuthConfigured();
}

/**
 * The connect-service Google connection state for the signed-in user:
 * whether the connect service is switched on at all, and whether this
 * user has finished connecting their Google account through it.
 */
export async function connectGoogleStatus(): Promise<{ configured: boolean; connected: boolean }> {
  const user = await requireUser();
  const { getConnectGoogleConnectionId, isConnectConfigured } = await import("@/lib/connect/client");
  const configured = isConnectConfigured();
  const connected = configured ? Boolean(await getConnectGoogleConnectionId(user.id)) : false;
  return { configured, connected };
}

const renameSchema = z.object({ id: z.string().min(1), name: z.string().trim().min(1).max(80) });

export async function renameCredential(input: z.infer<typeof renameSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  await prisma.credential.updateMany({
    where: { id: parsed.data.id, userId: user.id },
    data: { name: parsed.data.name },
  });
  revalidatePath("/personal/credentials");
  return { ok: true, data: undefined };
}

const describeSchema = z.object({ id: z.string().min(1), description: z.string().trim().max(512) });

export async function describeCredential(input: z.infer<typeof describeSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = describeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  await prisma.credential.updateMany({
    where: { id: parsed.data.id, userId: user.id },
    data: { description: parsed.data.description || null },
  });
  revalidatePath("/personal/credentials");
  return { ok: true, data: undefined };
}

export async function deleteCredential(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!id) return { ok: false, error: "Missing credential id" };
  await prisma.credential.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/personal/credentials");
  return { ok: true, data: undefined };
}
