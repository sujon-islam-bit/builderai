import { requireAdmin } from "@/lib/admin/guard";
import { getOverview } from "@/lib/admin/data";

/** "Export report" on the Overview page: a plain-text summary download. */
export async function GET() {
  await requireAdmin();
  const o = await getOverview();
  const lines = [
    "BuilderAI — owner report",
    `Generated: ${new Date().toISOString()}`,
    "",
    `Total users: ${o.totalUsers}`,
    `Pro subscribers: ${o.proCount}`,
    `MRR: $${o.mrr}`,
    `Credit pack revenue: $${o.packRevenue}`,
    `Agents created: ${o.totalAgents}`,
    `Agent runs: ${o.totalRuns}`,
    `Credits used: ${o.creditsUsed}`,
    `Signups today: ${o.signupsToday}`,
    `Signups this week: ${o.signupsWeek}`,
    `Failed runs today: ${o.failedToday}`,
    "",
    "Signups, last 30 days:",
    ...o.signupsByDay.map((d) => `${d.day},${d.count}`),
    "",
    "Runs, last 30 days:",
    ...o.runsByDay.map((d) => `${d.day},${d.count}`),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="builderai-report.txt"',
    },
  });
}
