import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpFlow } from "@/components/auth/sign-up-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { githubEnabled, googleEnabled } from "@/lib/auth";
import { getAdminSettingsCached } from "@/lib/admin/settings";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage() {
  // The admin panel can switch Google sign-in off.
  const googleOn = await getAdminSettingsCached()
    .then((s) => s.googleSignIn)
    .catch(() => true);
  // The flow draws its own heading, because it changes per step (email, then code).
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SignUpFlow googleEnabled={googleEnabled && googleOn} githubEnabled={githubEnabled} />
    </Suspense>
  );
}
