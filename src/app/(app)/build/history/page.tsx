import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { BuildHistoryList } from "@/components/build/build-history-list";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Chat history", robots: { index: false, follow: false } };

/** All build chats, n8n's Chat history page structure. */
async function History() {
  const user = await requireUser();
  const rows = await prisma.builderChat.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, title: true, updatedAt: true },
  });
  const chats = rows.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt.toISOString() }));
  return (
    <div className="mx-auto w-full max-w-[1265px] px-4 py-6 sm:px-6">
      <Link href="/build" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Back to AI Assistant
      </Link>
      <BuildHistoryList chats={chats} />
    </div>
  );
}

export default function BuildHistoryPage() {
  return (
    <Suspense fallback={<div className="h-40" />}>
      <History />
    </Suspense>
  );
}
