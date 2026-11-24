import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInFlow } from "@/components/auth/sign-in-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { githubEnabled, googleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  // The flow draws its own heading, because it changes per step (email, code, password).
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SignInFlow googleEnabled={googleEnabled} githubEnabled={githubEnabled} />
    </Suspense>
  );
}
