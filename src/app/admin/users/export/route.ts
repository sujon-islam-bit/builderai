import { requireAdmin } from "@/lib/admin/guard";
import { listAdminUsers } from "@/lib/admin/data";

/** "Export CSV" on the Users page. */
export async function GET() {
  await requireAdmin();
  const users = await listAdminUsers();
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    ["Name", "Email", "Plan", "Role", "Suspended", "Credits left", "Agents", "Last active", "Joined"].join(","),
    ...users.map((u) =>
      [
        esc(u.name),
        esc(u.email),
        esc(u.plan),
        esc(u.role),
        esc(u.suspended ? "yes" : "no"),
        u.creditsLeft,
        u.agents,
        esc(u.lastActive.toISOString()),
        esc(u.joined.toISOString()),
      ].join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="builderai-users.csv"',
    },
  });
}
