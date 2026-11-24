"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { finishAccount } from "@/lib/actions/finish-account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const ROLES = ["Personal", "Team", "Company"];
const GOALS = ["Research", "Support", "Review work", "Something else"];

type Step = "account" | "about";

/**
 * Onboarding for new accounts (after the email code, or the first Google/GitHub sign-in).
 * It lives on its own signed-in route so its Server Action is not caught by the
 * signed-out-only rules of /sign-up.
 */
export function WelcomeFlow({ initialName, email, needsPassword }: { initialName: string; email: string; needsPassword: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(initialName.trim() && !needsPassword ? "about" : "account");
  const [name, setName] = useState(initialName);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState(ROLES[0]);
  const [goal, setGoal] = useState(GOALS[0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function saveAccount() {
    if (needsPassword && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    setError(null);
    // `undefined` means the request never finished (connection dropped, page refreshed).
    const result = await finishAccount({ name, password: needsPassword ? password : undefined }).catch(() => undefined);
    setPending(false);
    if (!result?.ok) {
      setError(result?.error ?? "Could not save your account. Check your connection and try again.");
      return;
    }
    setStep("about");
  }

  function launch() {
    setPending(true);
    router.push("/launching?choose=1");
  }

  return (
    <div className="grid gap-8 text-left">
      <div className="text-center">
        <h1 className="text-2xl font-medium tracking-tight">{step === "account" ? "Finish your account" : "One last thing"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {step === "account" ? `Signed in as ${email}.` : "Tell us what you want to build. You can change your mind later."}
        </p>
      </div>

      {step === "account" && (
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void saveAccount();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" />
          </div>
          {needsPassword && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-11"
                />
                <p className="text-xs text-muted-foreground">At least 8 characters. You can still sign in with an email code.</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="confirm">Confirm password</Label>
                <Input
                  id="confirm"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className="h-11"
                />
              </div>
            </>
          )}
          <Button type="submit" className="h-11 rounded-lg bg-[#ffbcca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending}>
            {pending && <Loader2Icon className="animate-spin" />} Continue
          </Button>
        </form>
      )}

      {step === "about" && (
        <div className="grid gap-5">
          <div>
            <p className="text-sm font-medium">What describes you?</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {ROLES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={role === item}
                  onClick={() => setRole(item)}
                  className={cn("rounded-xl border px-2 py-2 text-sm", role === item && "border-foreground bg-muted")}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium">What do you want to build?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {GOALS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={goal === item}
                  onClick={() => setGoal(item)}
                  className={cn("rounded-xl border px-2 py-2 text-sm", goal === item && "border-foreground bg-muted")}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <Button type="button" className="h-11 rounded-lg bg-[#ffbcca] text-[#212121] hover:bg-[#ffadc4]" disabled={pending} onClick={launch}>
            {pending && <Loader2Icon className="animate-spin" />} Start launching
          </Button>
          <button type="button" className="text-sm text-muted-foreground hover:text-foreground" disabled={pending} onClick={launch}>
            Skip
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
