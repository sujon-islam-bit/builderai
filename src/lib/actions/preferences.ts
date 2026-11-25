"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

/**
 * Settings writes (item 11): profile name + the two real feature toggles.
 * The toggles are enforced where the features live (standalone-agent
 * create/run, the agent test chat) — these actions only store the choice.
 */

export async function updateProfileName(name: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) return { ok: false, error: "Name cannot be empty." };
  await prisma.user.update({ where: { id: user.id }, data: { name: trimmed } });
  revalidatePath("/settings/personal");
  return { ok: true };
}

export async function setAgentsEnabled(enabled: boolean): Promise<{ ok: boolean }> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { agentsEnabled: enabled } });
  revalidatePath("/settings/agents");
  return { ok: true };
}

export async function setChatEnabled(enabled: boolean): Promise<{ ok: boolean }> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { chatEnabled: enabled } });
  revalidatePath("/settings/chat");
  return { ok: true };
}

/** Read by the agent test chat to honour Settings → Chat. */
export async function getChatEnabled(): Promise<boolean> {
  const user = await requireUser();
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { chatEnabled: true } });
  return row?.chatEnabled ?? true;
}
