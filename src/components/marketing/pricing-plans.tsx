"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FREE_AGENT_LIMIT, PRO_PRICES, YEARLY_DISCOUNT, type BillingInterval } from "@/lib/billing-public";
import { useBillingUser } from "@/lib/billing-store";
import { openStripe } from "@/lib/open-stripe";
import { cn } from "@/lib/utils";

const FEATURES = {
  free: [
    `${FREE_AGENT_LIMIT} agents`,
    "Templates you can copy",
    "Built-in tools",
    "Live test chat",
    "Email, Google, or GitHub sign-in",
    "No card required",
  ],
  pro: [
    "Everything in Free",
    "Unlimited agents",
    "Same tools and templates",
    "Stripe checkout",
    "Cancel from the billing portal",
    "Yearly billing when you want it",
  ],
  business: [
    "Everything in Pro",
    "Help planning the setup",
    "Share your workflow with a link",
    "Private community access",
    "Priority support",
  ],
} as const;

/** A plan card on the pricing page. */
function PlanCard({
  name,
  price,
  detail,
  action,
  features,
  featured = false,
}: {
  name: string;
  price: string;
  detail: string;
  action: React.ReactNode;
  features: readonly string[];
  featured?: boolean;
}) {
  return (
    <article
      className={cn(
        "flex h-full min-h-[540px] w-full flex-col rounded-3xl border p-6",
        featured ? "bg-card shadow-[0_18px_40px_-28px_rgba(22,22,22,0.45)]" : "bg-background"
      )}
    >
      <span
        className={cn(
          "inline-flex w-fit rounded-lg px-2.5 py-1 text-xs font-medium",
          featured ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" : "bg-muted text-foreground",
        )}
      >
        {name}
      </span>
      <div className="mt-6 flex h-14 items-end gap-1">
        <span className="text-5xl leading-none font-medium tracking-tight">{price}</span>
        {price.startsWith("$") && <span className="mb-1 text-sm text-muted-foreground">/month</span>}
      </div>
      <p className="mt-4 h-12 text-sm leading-6 text-muted-foreground">{detail}</p>
      <div className="mt-5">{action}</div>
      <ul className="mt-6 grid gap-2.5">
        {features.map((item) => (
          <li key={item} className="flex gap-2 text-sm text-muted-foreground">
            <CheckIcon className="mt-0.5 size-4 shrink-0" />
            {item}
          </li>
        ))}
      </ul>
    </article>
  );
}

export function PricingPlans({
  plan,
  signedIn,
  choosing = false,
  justPaid = false,
  notice,
}: {
  plan: "free" | "pro";
  signedIn: boolean;
  choosing?: boolean;
  justPaid?: boolean;
  notice?: string;
}) {
  const storedPlan = useBillingUser((state) => state.plan);
  const storedUserId = useBillingUser((state) => state.userId);
  const [interval, setInterval] = useState<BillingInterval>("month");
  const [pending, setPending] = useState(false);
  const price = PRO_PRICES[interval];
  const yearly = interval === "year";
  const pro = (storedUserId ? storedPlan : plan) === "pro";

  async function subscribe() {
    setPending(true);
    try {
      await openStripe("/api/billing/checkout", { interval });
    } finally {
      // Runs even while the browser is leaving for Stripe, so pressing Back never finds a
      // stuck button.
      setPending(false);
    }
  }
  const quiet = "h-11 w-full rounded-xl bg-muted text-foreground shadow-none hover:bg-muted/80";
  const solid = "h-11 w-full rounded-xl bg-foreground text-background hover:bg-foreground/90";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20">
      {justPaid && pro && (
        <div role="status" className="mx-auto mb-8 max-w-xl animate-in rounded-[28px] border bg-card px-6 py-6 text-center fade-in slide-in-from-bottom-2 duration-500">
          <p className="text-sm font-medium text-brand">Enrolled</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">You&apos;re on Pro</p>
          <p className="mt-2 text-sm text-muted-foreground">Payment received. This account is enrolled on Pro. Invoices and cancellation are on the dashboard.</p>
          <Button className="mt-5 rounded-full" asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      )}
      {justPaid && signedIn && !pro && (
        <p role="status" className="mx-auto mb-8 max-w-xl rounded-2xl bg-muted px-4 py-3 text-center text-sm">
          Payment is still confirming. Refresh in a moment if Pro is not on this account yet.
        </p>
      )}
      {justPaid && !signedIn && (
        <p role="status" className="mx-auto mb-8 max-w-xl rounded-2xl bg-muted px-4 py-3 text-center text-sm">
          Payment received. <Link href="/sign-in?next=/pricing" className="font-medium text-brand">Sign in</Link> to move this payment to your account.
        </p>
      )}
      {notice && <p className="mx-auto mb-8 max-w-xl rounded-2xl bg-muted px-4 py-3 text-center text-sm">{notice}</p>}

      <div className="flex justify-center">
        <button
          type="button"
          aria-pressed={yearly}
          onClick={() => setInterval(yearly ? "month" : "year")}
          className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-[11px] tracking-[0.16em] text-muted-foreground uppercase"
        >
          Annual discount
          <span className={cn("rounded-md px-1.5 py-0.5 tracking-normal", yearly ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-muted")}>
            {YEARLY_DISCOUNT}%
          </span>
        </button>
      </div>

      <h1 className="mt-6 text-center text-4xl font-medium tracking-tight sm:text-5xl">{pro ? "You're on Pro" : "Choose a plan"}</h1>
      <p className="mx-auto mt-3 max-w-md text-center text-muted-foreground">
        {pro
          ? "This account is enrolled on Pro. Unlimited agents. Manage billing from the dashboard."
          : `Free includes ${FREE_AGENT_LIMIT} agents. Pro removes the cap. Checkout runs on Stripe.`}
      </p>
      <div className="mt-8 flex justify-center">
        <div className="inline-flex rounded-full border bg-background p-1 text-sm">
          {(["month", "year"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setInterval(value)}
              className={cn(
                "rounded-full px-5 py-1.5",
                interval === value ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              {value === "month" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-8 grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <PlanCard
          name="Free"
          price="$0"
          detail="The canvas, with a cap of 3 agents. No card required."
          features={FEATURES.free}
          action={
            <Button variant="ghost" className={quiet} asChild>
              <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                {signedIn ? (pro ? "Open dashboard" : choosing ? "Continue with Free" : "Current plan") : "Get started free"}
              </Link>
            </Button>
          }
        />
        <PlanCard
          name="Pro"
          price={price.label}
          detail={"billed" in price ? price.billed : "Unlimited agents. Cancel any time in Stripe."}
          features={FEATURES.pro}
          featured
          action={
            pro ? (
              <Button className={solid} asChild>
                <Link href="/dashboard">Current plan</Link>
              </Button>
            ) : signedIn ? (
              <Button className={solid} disabled={pending} onClick={subscribe}>
                {pending ? "Opening Stripe…" : "Upgrade to Pro"}
              </Button>
            ) : (
              // Sign-in sends the user back here afterwards.
              <Button className={solid} asChild>
                <Link href="/sign-in?next=/pricing">Upgrade to Pro</Link>
              </Button>
            )
          }
        />
        <PlanCard
          name="Business"
          price="Custom"
          detail="A conversation about a larger rollout. Not a self-serve checkout."
          features={FEATURES.business}
          action={
            <Button variant="ghost" className={quiet} asChild>
              <Link href="/contact">Contact sales</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
