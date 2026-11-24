"use client";

import { CheckIcon, Loader2Icon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

const STEPS = ["Checking your account", "Preparing your workspace", "Loading your canvas", "Ready to open"];

export default function LaunchingPage() {
  const router = useRouter();
  const choose = useSearchParams().get("choose") === "1";
  const next = choose ? "/pricing?choose=1" : "/assistant";
  const [index, setIndex] = useState(0);
  const done = index >= STEPS.length;

  useEffect(() => {
    if (done) {
      const open = window.setTimeout(() => router.push(next), 900);
      return () => window.clearTimeout(open);
    }
    const timer = window.setTimeout(() => setIndex((value) => value + 1), 1400);
    return () => window.clearTimeout(timer);
  }, [done, index, next, router]);

  const progress = Math.min(100, (index / STEPS.length) * 100);

  return (
    <div className="relative flex min-h-screen flex-col bg-[radial-gradient(circle, #d9d9d9_1px, transparent_1px)] [background-size:18px_18px] dark:bg-[radial-gradient(circle, #2a2a2a_1px, transparent_1px)]">
      <div className="flex items-center justify-between px-6 py-5">
        <Logo />
        <ThemeToggle />
      </div>
      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md rounded-[28px] border bg-background p-8 shadow-xl">
          <p className="text-sm font-medium text-brand">Launching</p>
          <h1 className="mt-2 text-3xl font-medium tracking-tight">Setting up your workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">This only takes a moment. You can open it as soon as the last step finishes.</p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-foreground transition-[width] duration-700" style={{ width: `${progress}%` }} />
          </div>
          <ol className="mt-6 grid gap-3">
            {STEPS.map((label, step) => {
              const state = step < index ? "done" : step === index && !done ? "active" : "wait";
              return (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-muted">
                    {state === "done" ? <CheckIcon className="size-3.5" /> : state === "active" ? <Loader2Icon className="size-3.5 animate-spin" /> : <span className="size-1.5 rounded-full bg-muted-foreground/40" />}
                  </span>
                  <span className={state === "wait" ? "text-muted-foreground" : "text-foreground"}>{label}</span>
                </li>
              );
            })}
          </ol>
          <Button className="mt-8 h-11 w-full rounded-xl bg-foreground text-background hover:bg-foreground/90" disabled={!done} onClick={() => router.push(next)}>
            {done ? "Open workspace" : "Setting up…"}
          </Button>
        </div>
      </main>
    </div>
  );
}
