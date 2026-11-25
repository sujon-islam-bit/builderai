import type { Metadata } from "next";
import { Suspense } from "react";
import { ByokForm } from "@/components/settings/byok-form";
import { TriggersManager, type TriggerRow } from "@/components/settings/triggers-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { getByokInfo } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

async function SettingsContent() {
  const user = await requireUser();
  const [byok, agents, triggers] = await Promise.all([
    getByokInfo(user.id),
    listAgentsForUser(user.id),
    prisma.agentTrigger.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { agent: { select: { name: true } } },
    }),
  ]);

  const rows: TriggerRow[] = triggers.map((t) => ({
    id: t.id,
    agentId: t.agentId,
    agentName: t.agent.name,
    input: t.input,
    enabled: t.enabled,
    timeOfDay: t.timeOfDay,
    daysOfWeek: t.daysOfWeek,
    timezone: t.timezone,
    nextRunAt: t.nextRunAt.toISOString(),
    lastRunAt: t.lastRunAt?.toISOString() ?? null,
    lastStatus: t.lastStatus,
    pausedReason: t.pausedReason,
  }));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 overflow-y-auto p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your own key, your automations — everything here is yours alone.</p>
      </div>
      <ByokForm initial={byok} />
      <TriggersManager agents={agents.map((a) => ({ id: a.id, name: a.name }))} triggers={rows} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96 rounded-xl" />}>
      <SettingsContent />
    </Suspense>
  );
}
