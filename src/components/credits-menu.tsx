"use client";

import { DollarSignIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { refreshCredits } from "@/lib/actions/billing";
import { CREDIT_PACKS, type CreditPackId } from "@/lib/billing-public";
import { openStripe } from "@/lib/open-stripe";
import { cn } from "@/lib/utils";

type Balance = { plan: "free" | "pro"; remaining: number; total: number; bonus: number };

/** Dispatched on `window` by the chat hook when a run ends. */
const RUN_FINISHED = "builderai:run-finished";

export function CreditsMenu(server: Balance) {
  // The layout renders this once and does not re-render on navigation, so keep a copy we can refresh.
  const [balance, setBalance] = useState(server);
  // A router.refresh() does send new server numbers: take them over the last refetch.
  const serverKey = `${server.plan}:${server.remaining}:${server.total}:${server.bonus}`;
  const [seenKey, setSeenKey] = useState(serverKey);
  if (seenKey !== serverKey) {
    setSeenKey(serverKey);
    setBalance(server);
  }

  const apply = useCallback((next: Awaited<ReturnType<typeof refreshCredits>>) => {
    if (next) setBalance({ plan: next.plan, remaining: next.remaining, total: next.total, bonus: next.bonus });
  }, []);

  // Every chat run spends a credit. A failed refetch keeps the old number.
  useEffect(() => {
    const onRunFinished = () => void refreshCredits().then(apply, () => undefined);
    window.addEventListener(RUN_FINISHED, onRunFinished);
    return () => window.removeEventListener(RUN_FINISHED, onRunFinished);
  }, [apply]);

  // Back from a credit-pack checkout (/assistant?credits=success&session_id=…): apply the pack, then show it.
  const search = useSearchParams();
  const paidSessionId = search.get("credits") === "success" ? search.get("session_id") : null;
  useEffect(() => {
    if (paidSessionId) void refreshCredits(paidSessionId).then(apply, () => undefined);
  }, [paidSessionId, apply]);

  const { plan, remaining, total, bonus } = balance;
  const includedLeft = Math.max(0, remaining - bonus);
  const pct = total === 0 ? 0 : Math.min(100, Math.round((includedLeft / total) * 100));
  const [packId, setPackId] = useState<CreditPackId>(CREDIT_PACKS[1].id);
  const [pending, setPending] = useState(false);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label={`${remaining} assistant credits left`}>
          <DollarSignIcon className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-4">
        <div>
          <div className="font-medium">Assistant credits</div>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{remaining.toLocaleString()} left</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {includedLeft.toLocaleString()} of {total.toLocaleString()} included this month
            {bonus > 0 ? ` · ${bonus.toLocaleString()} purchased` : ""}
          </p>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
        </div>
        {plan === "pro" ? (
          <>
            <p className="text-xs text-muted-foreground">Included credits reset on the 1st. Purchased credits stay on the account. Each reply uses 1.</p>
            <div role="radiogroup" aria-label="Credit packs" className="grid gap-1.5">
              {CREDIT_PACKS.map((pack) => {
                const selected = pack.id === packId;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPackId(pack.id)}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3 py-2 text-left",
                      selected ? "border-brand bg-brand/5" : "hover:bg-muted",
                    )}
                  >
                    <span className="text-sm font-medium">{pack.label} credits</span>
                    <span className="text-sm tabular-nums">{pack.price}</span>
                  </button>
                );
              })}
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={pending}
              onClick={() => {
                setPending(true);
                void openStripe("/api/billing/checkout", { pack: packId }).finally(() => setPending(false));
              }}
            >
              {pending ? "Opening Stripe…" : `Buy ${CREDIT_PACKS.find((pack) => pack.id === packId)?.label} credits`}
            </Button>
          </>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">Included credits reset on the 1st. Each reply uses 1. Credit packs are part of Pro.</p>
            <Button asChild size="sm" className="w-full">
              <Link href="/pricing">Upgrade to buy credits</Link>
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
