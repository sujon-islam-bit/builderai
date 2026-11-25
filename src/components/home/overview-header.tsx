import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

/**
 * The Overview header, mirroring n8n's Home: the "Overview" heading, a
 * plain subtitle, the five-number stats strip (real run data) and the six
 * tabs — Workflows, Agents, Credentials, Executions, Variables, Data
 * tables. Shared by every Overview tab page.
 */

export type OverviewTab = "workflows" | "agents" | "credentials" | "executions" | "variables" | "datatables";

const TABS: { key: OverviewTab; href: string; label: string; badge?: string }[] = [
  { key: "workflows", href: "/dashboard", label: "Workflows" },
  { key: "agents", href: "/dashboard/agents", label: "Agents", badge: "Preview" },
  { key: "credentials", href: "/dashboard/credentials", label: "Credentials" },
  { key: "executions", href: "/executions", label: "Executions" },
  { key: "variables", href: "/dashboard/variables", label: "Variables" },
  { key: "datatables", href: "/dashboard/datatables", label: "Data tables" },
];

function formatRunTime(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return "0s";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1).replace(/\.0$/, "")}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${rest}s`;
}

export async function OverviewHeader({ active }: { active: OverviewTab }) {
  const user = await requireUser();
  const [total, failed, avg] = await Promise.all([
    prisma.run.count({ where: { userId: user.id } }),
    prisma.run.count({ where: { userId: user.id, status: "error" } }),
    prisma.run.aggregate({ where: { userId: user.id, durationMs: { not: null } }, _avg: { durationMs: true } }),
  ]);
  const failureRate = total > 0 ? Math.round((failed / total) * 100) : 0;

  const stats: { label: string; value: string; title?: string }[] = [
    { label: "Prod. executions", value: String(total) },
    { label: "Failed prod. executions", value: String(failed) },
    { label: "Failure rate", value: `${failureRate}%` },
    {
      label: "Time saved",
      value: "--",
      title: "No estimate available yet. Time saved appears when workflows carry time estimates.",
    },
    { label: "Run time (avg.)", value: formatRunTime(avg._avg.durationMs) },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-1 text-sm text-muted-foreground">All the workflows, credentials and data tables you have access to</p>

      <div className="mt-6 grid grid-cols-2 overflow-hidden rounded-xl border sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((stat, i) => (
          <Link
            key={stat.label}
            href="/insights"
            title={stat.title}
            className={cn("px-4 py-3 hover:bg-muted/50", i > 0 && "border-l max-lg:[&:nth-child(3)]:border-l-0 max-sm:[&:nth-child(3)]:border-l")}
          >
            <span className="block text-xs text-muted-foreground">{stat.label}</span>
            <span className="mt-0.5 block text-lg font-semibold">{stat.value}</span>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active === tab.key ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
              active === tab.key
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.badge && (
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">{tab.badge}</span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
