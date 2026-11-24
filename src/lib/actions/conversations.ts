"use server";

import { prisma } from "@/lib/prisma";
import { memoryStore } from "@/lib/runtime/memory";
import { parseTranscript, type Transcript } from "@/lib/runtime/transcript";
import { requireUser } from "@/lib/session";

/** Conversation history for the test chat ("Optional conversation history"). */

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}

export interface StoredChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  transcript: Transcript | null;
  createdAt: string;
}

export async function listUserChats(): Promise<{ id: string; title: string }[]> {
  const user = await requireUser();
  const rows = await prisma.conversation.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 40,
    select: { id: true, title: true },
  });
  return rows.map((row) => ({ id: row.id, title: row.title || "New chat" }));
}

export async function listConversations(agentId: string): Promise<ConversationSummary[]> {
  const user = await requireUser();
  const conversations = await prisma.conversation.findMany({
    where: { agentId, userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { _count: { select: { messages: true } } },
  });
  return conversations.map((c) => ({
    id: c.id,
    title: c.title,
    updatedAt: c.updatedAt.toISOString(),
    messageCount: c._count.messages,
  }));
}

export async function getConversationMessages(conversationId: string): Promise<StoredChatMessage[]> {
  const user = await requireUser();
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId: user.id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!conversation) return [];
  return conversation.messages.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    transcript: m.trace ? parseTranscript(m.trace) : null,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function renameConversation(conversationId: string, title: string): Promise<{ ok: true; title: string } | { ok: false; error: string }> {
  const user = await requireUser();
  const next = title.trim().slice(0, 80);
  if (!next) return { ok: false, error: "Name is required." };
  const { count } = await prisma.conversation.updateMany({
    where: { id: conversationId, userId: user.id },
    data: { title: next },
  });
  if (!count) return { ok: false, error: "Chat not found." };
  return { ok: true, title: next };
}

export async function deleteConversation(conversationId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const { count } = await prisma.conversation.deleteMany({ where: { id: conversationId, userId: user.id } });
  // Only touch agent memory for a conversation this user actually owned (and just deleted).
  if (count > 0) await memoryStore.clear(conversationId);
  return { ok: count > 0 };
}
