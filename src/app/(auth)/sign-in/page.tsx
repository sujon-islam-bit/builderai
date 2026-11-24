import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInFlow } from "@/components/auth/sign-in-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { githubEnabled, googleEnabled } from "@/lib/auth";
import { getAdminSettingsCached } from "@/lib/admin/settings";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  // The admin panel can switch Google sign-in off.
  const googleOn = await getAdminSettingsCached()
    .then((s) => s.googleSignIn)
    .catch(() => true);
  // The flow draws its own heading, because it changes per step (email, code, password).
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SignInFlow googleEnabled={googleEnabled && googleOn} githubEnabled={githubEnabled} />
    </Suspense>
  );
}
