import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { getCurrentUser } from "@/lib/session";

/** A real session leaves sign-in and sign-up. A stale cookie does not. */
async function SignedOutOnly({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/assistant");
  return children;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <AuthShell>
          <div className="h-96" />
        </AuthShell>
      }
    >
      <SignedOutOnly>
        <AuthShell>{children}</AuthShell>
      </SignedOutOnly>
    </Suspense>
  );
}
