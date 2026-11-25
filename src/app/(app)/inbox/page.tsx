import type { Metadata } from "next";
import { CheckCircle2Icon, InboxIcon, XCircleIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ApprovalButtons } from "@/components/inbox/approval-buttons";
import { triggerLabel } from "@/components/runs/run-status";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inbox",
  robots: { index: false, follow: false },
};

function timeAgo(date: Date): string {
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** The Inbox: runs paused at a Human Approval step wait here for a yes/no. */
async function Inbox() {
  const user = await requireUser();
  const [pending, decided] = await Promise.all([
    prisma.approvalRequest.findMany({
      where: { userId: user.id, status: "pending" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.approvalRequest.findMany({
      where: { userId: user.id, status: { in: ["approved", "rejected"] } },
      orderBy: { decidedAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          When a run reaches a Human Approval step, it pauses here. Approve it and the run continues; reject it and the run takes the Rejected path.
        </p>
      </div>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Waiting for you ({pending.length})</h2>
        {pending.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center">
            <InboxIcon className="size-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Nothing is waiting. Paused runs will appear here.</p>
          </div>
        ) : (
          pending.map((item) => (
            <article key={item.id} className="grid gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/4 px-4 py-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{item.question}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.agentName} · {item.nodeLabel} · {triggerLabel(item.trigger)} · {timeAgo(item.createdAt)}
                  </p>
                </div>
                <ApprovalButtons approvalId={item.id} />
              </div>
              {item.previewText.trim() ? (
                <div className="rounded-xl bg-background/70 px-3.5 py-2.5">
                  <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">The run so far</p>
                  <p className="line-clamp-4 text-sm whitespace-pre-wrap">{item.previewText}</p>
                </div>
              ) : null}
            </article>
          ))
        )}
      </section>

      {decided.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Recent decisions</h2>
          {decided.map((item) => (
            <div key={item.id} className="flex items-center gap-3 rounded-xl border px-4 py-3">
              {item.status === "approved" ? (
                <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <XCircleIcon className="size-4 shrink-0 text-red-600 dark:text-red-400" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <span className="font-medium">{item.status === "approved" ? "Approved" : "Rejected"}</span>
                  <span className="text-muted-foreground"> — {item.question}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.agentName} · {item.decidedAt ? timeAgo(item.decidedAt) : ""}
                </p>
              </div>
              <Link href={`/executions/${item.runId}`} className="shrink-0 text-xs font-medium text-brand hover:underline">
                View run
              </Link>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense fallback={<div className="h-[calc(100svh-3.5rem)]" />}>
      <Inbox />
    </Suspense>
  );
}
