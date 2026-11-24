"use client";

import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-messages";
import { Button } from "@/components/ui/button";

/**
 * Landing page for the "Verify my email" button in the sign-in email.
 *
 * The code is only used after a click. Using it on page load would let link
 * scanners (or a crafted link) spend the code, and React Strict Mode would run
 * it twice in development and show "Invalid code" after a successful sign-in.
 */
function VerifyEmail() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const code = params.get("code") ?? "";
  const valid = email.includes("@") && /^\d{6}$/.test(code);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    setError(null);
    const { data, error: otpError } = await authClient.signIn.emailOtp({ email, otp: code });
    if (otpError) {
      setPending(false);
      setError(authErrorMessage(otpError, "That code is not valid."));
      return;
    }
    router.replace(data?.user?.name?.trim() ? "/launching" : "/welcome");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f6f6] px-6 dark:bg-[#121212]">
      <div className="w-full max-w-sm text-center">
        {!valid ? (
          <>
            <p className="text-sm text-destructive">This verification link is missing an email or a code.</p>
            <Button className="mt-6" asChild>
              <Link href="/sign-in">Back to sign in</Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-xl font-medium tracking-tight">Verify your email</h1>
            <p className="mt-2 text-sm break-words text-muted-foreground">
              Continue as {email}
            </p>
            <Button className="mt-6 h-11 w-full rounded-lg bg-[#ff8cca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending} onClick={() => void confirm()}>
              {pending && <Loader2Icon className="animate-spin" />} Continue
            </Button>
            {error && (
              <>
                <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
                <Button variant="outline" className="mt-3 w-full" asChild>
                  <Link href={`/sign-in?email=${encodeURIComponent(email)}`}>Get a new code</Link>
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
