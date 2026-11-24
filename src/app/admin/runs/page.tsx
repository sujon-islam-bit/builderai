import Link from "next/link";
import { connection } from "next/server";
import { listAdminRuns } from "@/lib/admin/data";
import { AdminHeader, Card, Pill, fmtDateTime, tdCls, thCls } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

const FILTERS: [string, string][] = [
  ["", "All"],
  ["success", "Success"],
  ["error", "Failed"],
];

export default async function AdminRunsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const status = sp.status ?? "";
  const runs = await listAdminRuns(status);
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Activity" title="Runs & activity" />
      <div className="flex gap-1.5">
        {FILTERS.map(([value, label]) => (
          <Link
            key={value || "all"}
            href={value ? `/admin/runs?status=${value}` : "/admin/runs"}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              status === value ? "bg-brand text-brand-foreground" : "border hover:bg-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </div>
      <Card className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className={thCls}>Time</th>
                <th className={thCls}>User</th>
                <th className={thCls}>Agent</th>
                <th className={thCls}>Tools</th>
                <th className={thCls}>Credits</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={6}>
                    <span className="text-muted-foreground">No runs yet.</span>
                  </td>
                </tr>
              )}
              {runs.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(r.at)}</td>
                  <td className={tdCls}>{r.userEmail}</td>
                  <td className={tdCls}>{r.agentName}</td>
                  <td className={tdCls + " text-muted-foreground"}>{r.tools.join(", ") || "—"}</td>
                  <td className={tdCls}>{r.credits}</td>
                  <td className={tdCls}>
                    <Pill tone={r.status === "success" ? "pink" : "outline"}>
                      {r.status === "success" ? "Success" : r.status === "error" ? "Failed" : r.status}
                    </Pill>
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
