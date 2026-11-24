import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSettings } from "@/lib/admin/settings";
import { AdminHeader, Card, Pill, fmtDateTime, outlineBtn, tdCls, thCls } from "@/components/admin/ui";
import { AbuseToggles, BlockedDomains, DismissFlagButton } from "@/components/admin/settings-forms";

interface Flag {
  id: string;
  item: string;
  reason: string;
  reporter: string;
  at: Date;
  reviewHref?: string;
}

/** The moderation queue is derived from real data: failed runs, error-heavy
 *  agents and brand-new accounts. Dismissed ids live in settings. */
async function getFlags(dismissed: string[]): Promise<Flag[]> {
  const skip = new Set(dismissed);
  const flags: Flag[] = [];

  const failedRuns = await prisma.run.findMany({
    where: { status: "error" },
    orderBy: { startedAt: "desc" },
    take: 15,
    include: { user: { select: { email: true } } },
  });
  for (const run of failedRuns) {
    const id = `run:${run.id}`;
    if (skip.has(id)) continue;
    const reason = (run.error ?? "Run failed").split("\n")[0].slice(0, 90);
    flags.push({
      id,
      item: `Run · ${run.agentName}`,
      reason,
      reporter: run.user.email,
      at: run.startedAt,
      reviewHref: `/executions/${run.id}`,
    });
  }

  const errorGroups = await prisma.run.groupBy({
    by: ["agentId", "agentName"],
    where: { status: "error", agentId: { not: null } },
    _count: { _all: true },
  });
  for (const group of errorGroups) {
    if (group._count._all < 3 || !group.agentId) continue;
    const id = `agent:${group.agentId}`;
    if (skip.has(id)) continue;
    flags.push({
      id,
      item: `Agent · ${group.agentName}`,
      reason: `${group._count._all} failed runs`,
      reporter: "System",
      at: new Date(),
      reviewHref: "/admin/agents",
    });
  }

  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
  const newUsers = await prisma.user.findMany({
    where: { createdAt: { gte: dayAgo }, role: "user" },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  for (const user of newUsers) {
    const id = `user:${user.id}`;
    if (skip.has(id)) continue;
    flags.push({
      id,
      item: `User · ${user.email}`,
      reason: "Signed up in the last 24 hours",
      reporter: "System",
      at: user.createdAt,
      reviewHref: `/admin/users?user=${user.id}`,
    });
  }

  return flags.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 25);
}

export default async function AdminModerationPage() {
  await connection();
  const settings = await getAdminSettings();
  const flags = await getFlags(settings.dismissedFlags);
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Control" title="Moderation" />

      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Flagged & reports</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>Item</th>
                <th className={thCls}>Reason</th>
                <th className={thCls}>Reporter</th>
                <th className={thCls}>When</th>
                <th className={thCls} />
              </tr>
            </thead>
            <tbody>
              {flags.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={5}>
                    <span className="text-muted-foreground">Nothing flagged. The queue is clear.</span>
                  </td>
                </tr>
              )}
              {flags.map((flag) => (
                <tr key={flag.id} className="border-b last:border-0">
                  <td className={tdCls + " font-medium"}>{flag.item}</td>
                  <td className={tdCls}>{flag.reason}</td>
                  <td className={tdCls}>{flag.reporter}</td>
                  <td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(flag.at)}</td>
                  <td className={tdCls}>
                    <span className="flex flex-wrap justify-end gap-2">
                      {flag.reviewHref && (
                        <Link href={flag.reviewHref} className={outlineBtn + " px-4 py-1.5 text-[13px]"}>
                          Review
                        </Link>
                      )}
                      <DismissFlagButton flagId={flag.id} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">HTTP tool safety</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The HTTP request tool never fetches these hosts. Private and local addresses are always blocked.
        </p>
        <div className="mt-4">
          <BlockedDomains initial={settings.blockedDomains} />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Abuse protection</h2>
        <div className="mt-2">
          <AbuseToggles initial={settings.abuse} />
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">
          <Pill tone="pink">Note</Pill>{" "}
          <span className="ml-1">
            Everyone signs in with an emailed code, so verification is always on in practice.
          </span>
        </p>
      </Card>
    </div>
  );
}
