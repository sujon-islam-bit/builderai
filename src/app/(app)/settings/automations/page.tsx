import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsHeader } from "@/components/settings/settings-ui";
import { TriggersManager, type TriggerRow } from "@/components/settings/triggers-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Automations", robots: { index: false, follow: false } };

async function AutomationsContent() {
  const user = await requireUser();
  const [agents, triggers] = await Promise.all([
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
  return <TriggersManager agents={agents.map((a) => ({ id: a.id, name: a.name }))} triggers={rows} />;
}

export default function AutomationsPage() {
  return (
    <div>
      <SettingsHeader
        title="Automations"
        plain="Agents that run by themselves at the times you set. Each run costs 1 credit, like a chat run."
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <AutomationsContent />
      </Suspense>
    </div>
  );
}
