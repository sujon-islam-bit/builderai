"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export type BuildChatActionResult = { ok: true } | { ok: false; error: string };

const renameSchema = z.object({
  chatId: z.string().min(1),
  title: z.string().trim().min(1).max(120),
});

/** Rename one of the user's build chats (the history views' Rename action). */
export async function renameBuilderChat(input: z.infer<typeof renameSchema>): Promise<BuildChatActionResult> {
  const user = await requireUser();
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Give the chat a name first." };
  const { count } = await prisma.builderChat.updateMany({
    where: { id: parsed.data.chatId, userId: user.id },
    data: { title: parsed.data.title },
  });
  if (count === 0) return { ok: false, error: "Chat not found" };
  revalidatePath("/build");
  revalidatePath("/build/history");
  return { ok: true };
}

/** Delete one of the user's build chats and its messages (cascade). */
export async function deleteBuilderChat(chatId: string): Promise<BuildChatActionResult> {
  const user = await requireUser();
  const { count } = await prisma.builderChat.deleteMany({ where: { id: chatId, userId: user.id } });
  if (count === 0) return { ok: false, error: "Chat not found" };
  revalidatePath("/build");
  revalidatePath("/build/history");
  return { ok: true };
}
