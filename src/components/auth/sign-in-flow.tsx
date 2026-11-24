"use client";

import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient, signIn } from "@/lib/auth-client";
import { authErrorMessage, oauthErrorMessage, safeNextPath } from "@/lib/auth-messages";
import { AuthHeading } from "@/components/auth/auth-heading";
import { CodeInput, useResendCooldown } from "@/components/auth/code-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...props}>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}

const CODE_LENGTH = 6;

export function SignInFlow({ googleEnabled, githubEnabled }: { googleEnabled: boolean; githubEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const presetCode = (params.get("code") ?? "").replace(/\D/g, "").slice(0, CODE_LENGTH);
  /** Where the user was going before sign-in (set by the proxy), e.g. /agents/abc. */
  const next = safeNextPath(params.get("next"));
  const [step, setStep] = useState<"email" | "code" | "password">(presetCode ? "code" : "email");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [code, setCode] = useState(presetCode);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(() => oauthErrorMessage(params.get("error")));
  const [pending, setPending] = useState(false);
  const resend = useResendCooldown();

  async function sendCode() {
    setPending(true);
    setError(null);
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    setPending(false);
    if (sendError) {
      setError(authErrorMessage(sendError, "Could not send the code."));
      return;
    }
    setCode("");
    setStep("code");
    resend.start();
  }

  async function verifyCode(otp: string) {
    if (pending || otp.length < CODE_LENGTH) return;
    setPending(true);
    setError(null);
    const { data, error: otpError } = await authClient.signIn.emailOtp({ email, otp });
    if (otpError) {
      setPending(false);
      setCode(""); // empty boxes, ready for the next try (focus stays in the field)
      setError(authErrorMessage(otpError, "That code is not valid."));
      return;
    }
    // An email code also creates an account for a new address. New accounts finish on /welcome.
    router.push(data?.user?.name?.trim() ? (next ?? "/launching") : "/welcome");
  }

  async function signInWithPassword() {
    setPending(true);
    setError(null);
    const { error: signError } = await signIn.email({ email, password });
    if (signError) {
      setPending(false);
      setError(authErrorMessage(signError, "Could not sign in."));
      return;
    }
    router.push(next ?? "/launching");
  }

  async function continueWith(provider: "google" | "github") {
    const enabled = provider === "google" ? googleEnabled : githubEnabled;
    if (!enabled) {
      setError(provider === "google" ? "Google sign-in is not configured." : "GitHub sign-in is not configured.");
      return;
    }
    setPending(true);
    setError(null);
    const { error: socialError } = await signIn.social({
      provider,
      callbackURL: next ?? "/launching",
      newUserCallbackURL: "/welcome",
      errorCallbackURL: "/sign-in",
    });
    if (socialError) {
      setPending(false);
      setError(authErrorMessage(socialError, "Sign-in failed."));
    }
  }

  function goTo(nextStep: "email" | "code" | "password") {
    setError(null);
    setCode("");
    setStep(nextStep);
  }

  return (
    <div className="grid gap-8 text-left">
      {step === "email" && <AuthHeading title="Sign in to your account">Enter your email and we&apos;ll send you a 6-digit code.</AuthHeading>}
      {step === "code" && (
        <AuthHeading title="Check your email">
          We sent a 6-digit code to <span className="font-medium wrap-anywhere text-foreground">{email}</span>. It expires in 5 minutes.
        </AuthHeading>
      )}
      {step === "password" && <AuthHeading title="Sign in with a password">Use the email and password for your account.</AuthHeading>}

      <div className="grid gap-6">
        {step === "email" && (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void sendCode();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="h-11"
              />
            </div>
            <Button type="submit" className="h-11 rounded-lg bg-[#ff8cca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending}>
              {pending && <Loader2Icon className="animate-spin" />} Continue
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={() => void continueWith("google")} disabled={pending}>
              <GoogleIcon className="size-4" /> Continue with Google
            </Button>
            {githubEnabled && (
              <Button type="button" variant="outline" className="h-11" onClick={() => void continueWith("github")} disabled={pending}>
                Continue with GitHub
              </Button>
            )}
            <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => goTo("password")}>
              Use a password instead
            </button>
          </form>
        )}

        {step === "code" && (
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void verifyCode(code);
            }}
          >
            <CodeInput
              value={code}
              onChange={(value) => {
                setCode(value);
                if (error) setError(null);
              }}
              onComplete={(value) => void verifyCode(value)}
              invalid={Boolean(error)}
              autoFocus
              label="6-digit code from your email"
            />
            <Button type="submit" className="h-11 rounded-lg bg-[#ff8cca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending || code.length < CODE_LENGTH}>
              {pending && <Loader2Icon className="animate-spin" />} Verify and continue
            </Button>
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <button type="button" className="hover:text-foreground" onClick={() => goTo("email")} disabled={pending}>
                Use a different email
              </button>
              <button
                type="button"
                className="tabular-nums hover:text-foreground disabled:hover:text-muted-foreground"
                onClick={() => void sendCode()}
                disabled={pending || resend.secondsLeft > 0}
              >
                {resend.secondsLeft > 0 ? `Resend code in ${resend.secondsLeft}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}

        {step === "password" && (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void signInWithPassword();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="email-password">Email</Label>
              <Input
                id="email-password"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-11"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-11"
              />
            </div>
            <Button type="submit" className="h-11 rounded-lg bg-[#ff8cca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending}>
              {pending && <Loader2Icon className="animate-spin" />} Sign in
            </Button>
            <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => goTo("email")}>
              Use an email code instead
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href="/sign-up" className="font-medium text-foreground underline-offset-4 hover:underline">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
