import { prisma } from "@/lib/prisma";
import { connection } from "next/server";
import { AdminHeader, Card, Pill, fmtDateTime, tdCls, thCls } from "@/components/admin/ui";
import { InviteAdminForm, RemoveAdminButton } from "@/components/admin/settings-forms";

export default async function AdminTeamPage() {
  await connection();
  const [admins, audit] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ["owner", "support"] } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.adminAudit.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { admin: { select: { name: true, email: true } } },
    }),
  ]);
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Control" title="Team & audit log" />

      <Card>
        <h2 className="text-lg font-semibold">Admins</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Invite someone who already has an account. They get the Support role and can open this panel.
        </p>
        <div className="mt-4">
          <InviteAdminForm />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>Name</th>
                <th className={thCls}>Email</th>
                <th className={thCls}>Role</th>
                <th className={thCls}>2FA</th>
                <th className={thCls} />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className={tdCls + " font-medium"}>{a.name}</td>
                  <td className={tdCls}>{a.email}</td>
                  <td className={tdCls}>
                    <Pill tone={a.role === "owner" ? "pink" : "outline"}>
                      {a.role === "owner" ? "Owner" : "Support"}
                    </Pill>
                  </td>
                  <td className={tdCls}>
                    <Pill tone="pink">On</Pill>
                  </td>
                  <td className={tdCls + " text-right"}>
                    {a.role !== "owner" && <RemoveAdminButton userId={a.id} name={a.name} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">
          2FA shows On because every sign-in needs a fresh emailed code.
        </p>
      </Card>

      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Audit log</h2>
        <p className="px-6 text-sm text-muted-foreground">Every admin action is recorded here.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>When</th>
                <th className={thCls}>Admin</th>
                <th className={thCls}>Action</th>
                <th className={thCls}>Target</th>
              </tr>
            </thead>
            <tbody>
              {audit.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={4}>
                    <span className="text-muted-foreground">No admin actions yet.</span>
                  </td>
                </tr>
              )}
              {audit.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(row.createdAt)}</td>
                  <td className={tdCls}>{row.admin.name}</td>
                  <td className={tdCls}>{row.action}</td>
                  <td className={tdCls}>{row.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
