import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { WelcomeFlow } from "@/components/auth/welcome-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false, follow: false },
};

/** The session and account rows are request data, so they stream in behind Suspense. */
async function Welcome() {
  const user = await requireUser();
  const accounts = await prisma.account.findMany({ where: { userId: user.id }, select: { providerId: true } });
  const hasPassword = accounts.some((account) => account.providerId === "credential");
  const hasSocial = accounts.some((account) => account.providerId !== "credential");
  // Email-code accounts have no password yet. Google/GitHub accounts don't need one.
  return <WelcomeFlow initialName={user.name} email={user.email} needsPassword={!hasPassword && !hasSocial} />;
}

export default function WelcomePage() {
  return (
    <AuthShell>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Welcome />
      </Suspense>
    </AuthShell>
  );
}
