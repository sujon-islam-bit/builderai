import "server-only";

import { prisma } from "@/lib/prisma";
import { assistantCredits } from "@/lib/billing";
import { CREDIT_PACKS } from "@/lib/billing-public";

/* ─── Overview ─── */

export interface DayCount {
  day: string; // YYYY-MM-DD
  count: number;
}

function last30Days(): string[] {
  const days: string[] = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function bucketize(dates: Date[], days: string[]): DayCount[] {
  const counts = new Map(days.map((d) => [d, 0]));
  for (const date of dates) {
    const key = date.toISOString().slice(0, 10);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return days.map((day) => ({ day, count: counts.get(day) ?? 0 }));
}

export interface ActivityRow {
  at: Date;
  who: string;
  what: string;
  pill: string; // "Success" | "Failed" | "Pro" | "New"
}

export async function getOverview() {
  const days = last30Days();
  const since = new Date(days[0] + "T00:00:00.000Z");
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 7);

  const [
    totalUsers,
    totalAgents,
    totalRuns,
    creditsUsed,
    proCount,
    signupsToday,
    signupsWeek,
    failedToday,
    signupDates,
    runDates,
    recentRuns,
    recentUsers,
    recentPurchases,
    purchases,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.agent.count(),
    prisma.run.count(),
    prisma.creditUsage.count(),
    prisma.user.count({ where: { plan: "pro" } }),
    prisma.user.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.user.count({ where: { createdAt: { gte: weekStart } } }),
    prisma.run.count({ where: { status: "error", startedAt: { gte: todayStart } } }),
    prisma.user.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.run.findMany({ where: { startedAt: { gte: since } }, select: { startedAt: true } }),
    prisma.run.findMany({
      orderBy: { startedAt: "desc" },
      take: 6,
      include: { user: { select: { email: true } } },
    }),
    prisma.user.findMany({ orderBy: { createdAt: "desc" }, take: 4 }),
    prisma.creditPurchase.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
      include: { user: { select: { email: true } } },
    }),
    prisma.creditPurchase.findMany({ select: { credits: true, refunded: true } }),
  ]);

  const packRevenue = purchases
    .filter((p) => !p.refunded)
    .reduce((sum, p) => sum + (CREDIT_PACKS.find((pack) => pack.credits === p.credits)?.cents ?? 0) / 100, 0);

  const activity: ActivityRow[] = [
    ...recentRuns.map((r) => ({
      at: r.startedAt,
      who: r.user.email,
      what: `Ran ${r.agentName}`,
      pill: r.status === "success" ? "Success" : r.status === "error" ? "Failed" : "New",
    })),
    ...recentUsers.map((u) => ({
      at: u.createdAt,
      who: u.email,
      what: u.plan === "pro" ? "Signed up on Pro" : "Signed up",
      pill: u.plan === "pro" ? "Pro" : "New",
    })),
    ...recentPurchases.map((p) => ({
      at: p.createdAt,
      who: p.user.email,
      what: `Bought ${p.credits.toLocaleString()} credits`,
      pill: "Pro",
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8);

  return {
    totalUsers,
    totalAgents,
    totalRuns,
    creditsUsed,
    proCount,
    mrr: proCount * 19,
    packRevenue,
    signupsToday,
    signupsWeek,
    failedToday,
    signupsByDay: bucketize(signupDates.map((u) => u.createdAt), days),
    runsByDay: bucketize(runDates.map((r) => r.startedAt), days),
    activity,
  };
}

/* ─── Users ─── */

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  plan: string;
  role: string;
  suspended: boolean;
  creditsLeft: number;
  agents: number;
  lastActive: Date;
  joined: Date;
}

export async function listAdminUsers(query = "", plan = ""): Promise<AdminUserRow[]> {
  const users = await prisma.user.findMany({
    where: {
      ...(query
        ? {
            OR: [
              { email: { contains: query, mode: "insensitive" as const } },
              { name: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(plan ? { plan } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { agents: true } },
      sessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
    },
  });
  return Promise.all(
    users.map(async (u) => {
      const credits = await assistantCredits(u.id).catch(() => null);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        plan: u.plan,
        role: u.role,
        suspended: u.suspended,
        creditsLeft: credits?.remaining ?? u.bonusCredits,
        agents: u._count.agents,
        lastActive: u.sessions[0]?.updatedAt ?? u.updatedAt,
        joined: u.createdAt,
      };
    }),
  );
}

export interface CreditHistoryRow {
  at: Date;
  change: number;
  reason: string;
  by: string;
}

export async function getCreditHistory(userId: string): Promise<CreditHistoryRow[]> {
  const [usage, purchases, audits] = await Promise.all([
    prisma.creditUsage.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.creditPurchase.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.adminAudit.findMany({
      where: { targetUserId: userId, creditDelta: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const rows: CreditHistoryRow[] = [
    ...usage.map((u) => ({
      at: u.createdAt,
      change: -1,
      reason: u.source === "pack" ? "Agent run (pack credit)" : "Agent run",
      by: "System",
    })),
    ...purchases.map((p) => ({
      at: p.createdAt,
      change: p.credits,
      reason: p.refunded ? "Credit pack (refunded)" : "Credit pack",
      by: "Paddle",
    })),
    ...audits.map((a) => ({
      at: a.createdAt,
      change: a.creditDelta ?? 0,
      reason: a.action,
      by: "You",
    })),
  ];
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 50);
}

/* ─── Runs ─── */

export interface AdminRunRow {
  id: string;
  at: Date;
  userEmail: string;
  agentName: string;
  tools: string[];
  credits: number;
  status: string;
}

export async function listAdminRuns(status = ""): Promise<AdminRunRow[]> {
  const runs = await prisma.run.findMany({
    where: status ? { status } : {},
    orderBy: { startedAt: "desc" },
    take: 60,
    include: { user: { select: { email: true } } },
  });
  return runs.map((r) => {
    const steps = Array.isArray(r.steps) ? (r.steps as { tools?: { name: string }[] }[]) : [];
    const tools = [...new Set(steps.flatMap((s) => (s.tools ?? []).map((t) => t.name)))];
    return {
      id: r.id,
      at: r.startedAt,
      userEmail: r.user.email,
      agentName: r.agentName,
      tools,
      credits: r.creditsUsed,
      status: r.status,
    };
  });
}

/* ─── Agents ─── */

export interface AdminAgentRow {
  id: string;
  name: string;
  ownerEmail: string;
  nodes: number;
  runs: number;
  disabled: boolean;
  templateId: string | null;
}

export async function listAdminAgents(): Promise<AdminAgentRow[]> {
  const agents = await prisma.agent.findMany({
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { user: { select: { email: true } }, _count: { select: { runs: true } } },
  });
  return agents.map((a) => {
    const graph = a.graph as { nodes?: unknown[] } | null;
    return {
      id: a.id,
      name: a.name,
      ownerEmail: a.user.email,
      nodes: Array.isArray(graph?.nodes) ? graph.nodes.length : 0,
      runs: a._count.runs,
      disabled: a.disabled,
      templateId: a.templateId,
    };
  });
}

/* ─── Billing ─── */

export async function getBilling() {
  const [proCount, purchases, failedCount] = await Promise.all([
    prisma.user.count({ where: { plan: "pro" } }),
    prisma.creditPurchase.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { email: true } } },
    }),
    prisma.creditPurchase.count({ where: { refunded: true } }),
  ]);
  return {
    mrr: proCount * 19,
    proCount,
    failedCount,
    transactions: purchases.map((p) => ({
      id: p.id,
      at: p.createdAt,
      userEmail: p.user.email,
      item: `${p.credits.toLocaleString()} credit pack`,
      amount: (CREDIT_PACKS.find((pack) => pack.credits === p.credits)?.cents ?? 0) / 100,
      status: p.refunded ? "Refunded" : "Paid",
    })),
  };
}
