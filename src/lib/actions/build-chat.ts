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

export interface BuilderChatDetail {
  id: string;
  title: string;
  messages: {
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAgentId: string | null;
    createdAgentName: string | null;
  }[];
}

/**
 * Load one of the user's build chats with its messages. The chat page
 * renders the open chat on the server for the first load; when the user
 * switches chats from the sidebar, the client calls this to swap the
 * conversation in place (client-side navigation alone does not re-run
 * the page's server reads under Cache Components).
 */
export async function getBuilderChat(chatId: string): Promise<BuilderChatDetail | null> {
  const user = await requireUser();
  const chat = await prisma.builderChat.findFirst({
    where: { id: chatId, userId: user.id },
    select: { id: true, title: true },
  });
  if (!chat) return null;
  const rows = await prisma.builderMessage.findMany({
    where: { chatId: chat.id },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: { id: true, role: true, content: true, createdAgentId: true },
  });
  const agentIds = [...new Set(rows.flatMap((r) => (r.createdAgentId ? [r.createdAgentId] : [])))];
  const agents = agentIds.length
    ? await prisma.agent.findMany({ where: { id: { in: agentIds } }, select: { id: true, name: true } })
    : [];
  const nameById = new Map(agents.map((a) => [a.id, a.name]));
  return {
    id: chat.id,
    title: chat.title,
    messages: rows.map((r) => ({
      id: r.id,
      role: r.role === "assistant" ? "assistant" : "user",
      content: r.content,
      createdAgentId: r.createdAgentId,
      createdAgentName: r.createdAgentId ? (nameById.get(r.createdAgentId) ?? null) : null,
    })),
  };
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
