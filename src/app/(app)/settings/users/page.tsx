import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Users", robots: { index: false, follow: false } };

export default async function UsersPage() {
  const session = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: session.id }, select: { role: true } });
  const isStaff = me?.role === "owner" || me?.role === "support";
  const users = await prisma.user.findMany({
    where: isStaff ? {} : { id: session.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true, plan: true, createdAt: true },
  });
  return (
    <div>
      <SettingsHeader
        title={`Users (${users.length})`}
        plain={
          isStaff
            ? "Everyone who has an account here. This list is read-only — manage accounts from the Admin panel."
            : "Your workspace has one account: yours. Team accounts are not part of your plan yet."
        }
      >
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          Invite <SoonPill />
        </span>
      </SettingsHeader>
      <Card>
        <CardContent className="divide-y p-0">
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{u.name}</p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="secondary" className="text-[10px] capitalize">
                  {u.plan}
                </Badge>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {u.role}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
