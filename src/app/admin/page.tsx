import { getOverview, type DayCount } from "@/lib/admin/data";
import { connection } from "next/server";
import { AdminHeader, Card, Label, Pill, fmtDateTime, primaryBtn, tdCls, thCls } from "@/components/admin/ui";

function LineChart({ data }: { data: DayCount[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const w = 520;
  const h = 140;
  const points = data
    .map((d, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - 8 - (d.count / max) * (h - 24)).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-4 w-full" role="img" aria-label="Signups chart">
      <polyline points={points} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) =>
        i % 7 === 0 || i === data.length - 1 ? (
          <text
            key={d.day}
            x={(i / (data.length - 1)) * w}
            y={h - 0}
            textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground"
            fontSize="10"
          >
            {d.day.slice(5)}
          </text>
        ) : null,
      )}
    </svg>
  );
}

function BarChart({ data }: { data: DayCount[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="mt-4 flex h-[140px] items-end gap-[3px]" role="img" aria-label="Runs chart">
      {data.map((d) => (
        <div key={d.day} className="flex-1 rounded-t bg-brand/80" style={{ height: `${Math.max(3, (d.count / max) * 100)}%` }} title={`${d.day}: ${d.count}`} />
      ))}
    </div>
  );
}

export default async function AdminOverviewPage() {
  await connection();
  const o = await getOverview();
  const stats: [string, string][] = [
    ["Total users", o.totalUsers.toLocaleString()],
    ["Agents created", o.totalAgents.toLocaleString()],
    ["Agent runs", o.totalRuns.toLocaleString()],
    ["Credits used", o.creditsUsed.toLocaleString()],
  ];
  return (
    <div className="space-y-6">
      <AdminHeader
        eyebrow="Manage"
        title="Overview"
        action={
          <a href="/admin/export" className={primaryBtn}>
            Export report
          </a>
        }
      />

      <div className="rounded-[28px] bg-brand p-6 text-brand-foreground sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] uppercase opacity-80">
              Revenue this month
            </p>
            <p className="mt-2 text-[32px] leading-none font-semibold">
              ${(o.mrr + o.packRevenue).toLocaleString()}
            </p>
            <p className="mt-2 text-sm opacity-80">
              From {o.proCount} Pro subscriber{o.proCount === 1 ? "" : "s"}
              {o.packRevenue ? ` + $${o.packRevenue} in credit packs` : ""}
            </p>
          </div>
          <ul className="space-y-1.5 text-sm">
            <li>New signups today · {o.signupsToday}</li>
            <li>New signups this week · {o.signupsWeek}</li>
            <li>Failed runs today · {o.failedToday}</li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <Card key={label} className="p-5">
            <Label>{label}</Label>
            <p className="mt-2 text-[32px] leading-none font-semibold">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Signups, last 30 days</h2>
          <LineChart data={o.signupsByDay} />
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Runs per day</h2>
          <BarChart data={o.runsByDay} />
        </Card>
      </div>

      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Recent activity</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>When</th>
                <th className={thCls}>Who</th>
                <th className={thCls}>What happened</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody>
              {o.activity.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={4}>
                    <span className="text-muted-foreground">No activity yet.</span>
                  </td>
                </tr>
              )}
              {o.activity.map((row, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className={tdCls + " whitespace-nowrap text-muted-foreground"}>{fmtDateTime(row.at)}</td>
                  <td className={tdCls}>{row.who}</td>
                  <td className={tdCls}>{row.what}</td>
                  <td className={tdCls}>
                    <Pill tone={row.pill === "Failed" ? "outline" : "pink"}>{row.pill}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
