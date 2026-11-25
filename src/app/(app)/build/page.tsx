import type { Metadata } from "next";
import { Suspense } from "react";
import { BuildChat, type BuildChatMessage } from "@/components/build/build-chat";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Build with AI",
  robots: { index: false, follow: false },
};

type BuildSearchParams = Promise<{ c?: string; space?: string }>;

/** Build-with-AI: describe an agent in plain words, the assistant builds it. */
async function Build({ searchParams }: { searchParams: BuildSearchParams }) {
  const { c, space } = await searchParams;
  const user = await requireUser();

  const projectRows = await prisma.project.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true },
  });
  const initialSpace = space && projectRows.some((p) => p.id === space) ? space : null;

  const chatRows = await prisma.builderChat.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: { id: true, title: true, updatedAt: true },
  });
  const chats = chatRows.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt.toISOString() }));
  const open = c ? chats.find((chat) => chat.id === c) ?? null : null;

  let initialMessages: BuildChatMessage[] = [];
  if (open) {
    const rows = await prisma.builderMessage.findMany({
      where: { chatId: open.id },
      orderBy: { createdAt: "asc" },
      take: 100,
      select: { id: true, role: true, content: true, createdAgentId: true },
    });
    const agentIds = [...new Set(rows.flatMap((r) => (r.createdAgentId ? [r.createdAgentId] : [])))];
    const agents = agentIds.length
      ? await prisma.agent.findMany({ where: { id: { in: agentIds } }, select: { id: true, name: true } })
      : [];
    const nameById = new Map(agents.map((a) => [a.id, a.name]));
    initialMessages = rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      createdAgentId: r.createdAgentId,
      createdAgentName: r.createdAgentId ? (nameById.get(r.createdAgentId) ?? null) : null,
    }));
  }

  return (
    <BuildChat
      key={open?.id ?? "new"}
      chats={chats}
      initialChatId={open?.id ?? null}
      initialMessages={initialMessages}
      projects={projectRows}
      initialSpace={initialSpace}
    />
  );
}

export default function BuildPage({ searchParams }: { searchParams: BuildSearchParams }) {
  return (
    <Suspense fallback={<div className="h-[calc(100svh-3.5rem)]" />}>
      <Build searchParams={searchParams} />
    </Suspense>
  );
}
