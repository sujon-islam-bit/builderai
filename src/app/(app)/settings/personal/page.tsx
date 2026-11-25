import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { PersonalForm } from "./personal-form";

export const metadata: Metadata = { title: "Profile & preferences", robots: { index: false, follow: false } };

export default async function PersonalPage() {
  const session = await requireUser();
  const row = await prisma.user.findUnique({
    where: { id: session.id },
    select: { name: true, email: true, role: true },
  });
  const user = {
    name: row?.name ?? session.name,
    email: row?.email ?? session.email,
    role: row?.role ?? "user",
  };
  return (
    <div>
      <SettingsHeader title="Profile & preferences" plain="Your name, sign-in email and how the app looks." />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Basic information</CardTitle>
        </CardHeader>
        <CardContent>
          <PersonalForm name={user.name} email={user.email} role={user.role} />
        </CardContent>
      </Card>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Security</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Two-factor authentication (2FA)</p>
              <p className="text-sm text-muted-foreground">Not set up. An extra code step when you sign in.</p>
            </div>
            <SoonPill />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
