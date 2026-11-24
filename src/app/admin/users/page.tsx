import Link from "next/link";
import { connection } from "next/server";
import { getCreditHistory, listAdminUsers } from "@/lib/admin/data";
import { AdminHeader, Card, Pill, fieldCls, fmtDate, fmtDateTime, primaryBtn, tdCls, thCls } from "@/components/admin/ui";
import { UserActions } from "@/components/admin/user-actions";
import { cn } from "@/lib/utils";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string; user?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const users = await listAdminUsers(sp.q ?? "", sp.plan ?? "");
  const selected = users.find((u) => u.id === sp.user) ?? users[0] ?? null;
  const history = selected ? await getCreditHistory(selected.id) : [];

  return (
    <div className="space-y-6">
      <AdminHeader
        eyebrow="Accounts"
        title="Users"
        action={
          <a href="/admin/users/export" className={primaryBtn}>
            Export CSV
          </a>
        }
      />

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Search by name or email"
          className={fieldCls + " max-w-xs"}
        />
        <div className="flex gap-1.5">
          {[
            ["", "All plans"],
            ["free", "Free"],
            ["pro", "Pro"],
          ].map(([value, label]) => (
            <button
              key={value || "all"}
              type="submit"
              name="plan"
              value={value}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium",
                (sp.plan ?? "") === value
                  ? "bg-brand text-brand-foreground"
                  : "border hover:bg-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </form>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className={thCls}>User</th>
                  <th className={thCls}>Plan</th>
                  <th className={thCls}>Credits</th>
                  <th className={thCls}>Agents</th>
                  <th className={thCls}>Last active</th>
                  <th className={thCls}>Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr>
                    <td className={tdCls} colSpan={6}>
                      <span className="text-muted-foreground">No users match.</span>
                    </td>
                  </tr>
                )}
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className={cn(
                      "border-b last:border-0 hover:bg-muted/50",
                      selected?.id === u.id && "bg-brand/5",
                    )}
                  >
                    <td className={tdCls}>
                      <Link
                        href={`/admin/users?user=${u.id}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}${sp.plan ? `&plan=${sp.plan}` : ""}`}
                        className="block"
                      >
                        <span className="font-medium">{u.name}</span>
                        <span className="block text-[13px] text-muted-foreground">{u.email}</span>
                      </Link>
                    </td>
                    <td className={tdCls}>
                      <Pill tone={u.plan === "pro" ? "pink" : "outline"}>
                        {u.plan === "pro" ? "Pro" : "Free"}
                      </Pill>
                      {u.suspended && (
                        <span className="ml-1.5">
                          <Pill tone="outline">Suspended</Pill>
                        </span>
                      )}
                      {u.role === "owner" && (
                        <span className="ml-1.5">
                          <Pill tone="pink">Owner</Pill>
                        </span>
                      )}
                    </td>
                    <td className={tdCls}>{u.creditsLeft.toLocaleString()}</td>
                    <td className={tdCls}>{u.agents}</td>
                    <td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(u.lastActive)}</td>
                    <td className={tdCls + " whitespace-nowrap"}>{fmtDate(u.joined)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {selected && (
          <Card>
            <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              Account
            </p>
            <div className="mt-3">
              <UserActions
                user={{
                  id: selected.id,
                  name: selected.name,
                  email: selected.email,
                  plan: selected.plan,
                  role: selected.role,
                  suspended: selected.suspended,
                  creditsLeft: selected.creditsLeft,
                  agents: selected.agents,
                }}
              />
            </div>
          </Card>
        )}
      </div>

      {selected && (
        <Card className="p-0">
          <h2 className="px-6 pt-6 text-lg font-semibold">
            Credit history for {selected.name}
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-y">
                  <th className={thCls}>Date</th>
                  <th className={thCls}>Change</th>
                  <th className={thCls}>Reason</th>
                  <th className={thCls}>By</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 && (
                  <tr>
                    <td className={tdCls} colSpan={4}>
                      <span className="text-muted-foreground">No credit movement yet.</span>
                    </td>
                  </tr>
                )}
                {history.map((row, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(row.at)}</td>
                    <td className={tdCls}>{row.change > 0 ? `+${row.change}` : row.change}</td>
                    <td className={tdCls}>{row.reason}</td>
                    <td className={tdCls}>{row.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
