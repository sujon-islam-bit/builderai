import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpFlow } from "@/components/auth/sign-up-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { githubEnabled, googleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  // The flow draws its own heading, because it changes per step (email, then code).
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SignUpFlow googleEnabled={googleEnabled} githubEnabled={githubEnabled} />
    </Suspense>
  );
}
