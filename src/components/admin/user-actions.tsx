"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteUser,
  giveCredits,
  removeCredits,
  resetUserPassword,
  setUserPlan,
  setUserSuspended,
  type ActionResult,
} from "@/lib/actions/admin";
import { fieldCls, outlineBtn, primaryBtn } from "@/components/admin/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export interface PanelUser {
  id: string;
  name: string;
  email: string;
  plan: string;
  role: string;
  suspended: boolean;
  creditsLeft: number;
  agents: number;
}

export function UserActions({ user }: { user: PanelUser }) {
  const router = useRouter();
  const [amount, setAmount] = useState("100");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function run(fn: () => Promise<ActionResult>, after?: () => void) {
    setError("");
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message);
        after?.();
        router.refresh();
      } else {
        setError(res.message);
        toast.error(res.message);
      }
    });
  }

  const n = Number(amount);
  const isOwner = user.role === "owner";

  return (
    <div className="space-y-5">
      <div>
        <p className="text-base font-semibold">{user.name}</p>
        <p className="text-sm break-all text-muted-foreground">{user.email}</p>
        <p className="mt-2 text-sm">
          {user.creditsLeft.toLocaleString()} credits, {user.agents} agents
          {user.suspended ? " · Suspended" : ""}
        </p>
      </div>

      <div>
        <label htmlFor="credit-amount" className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
          Credits
        </label>
        <input
          id="credit-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="numeric"
          className={fieldCls + " mt-1.5"}
        />
        {error && <p className="mt-1.5 text-[13px] text-[#d03b3b]">{error}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => giveCredits(user.id, n))}
            className={primaryBtn}
          >
            Give credits
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => removeCredits(user.id, n))}
            className={outlineBtn}
          >
            Remove credits
          </button>
        </div>
      </div>

      <div className="space-y-2 border-t pt-4">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setUserPlan(user.id, user.plan === "pro" ? "free" : "pro"))}
          className={outlineBtn + " w-full"}
        >
          {user.plan === "pro" ? "Move to Free plan" : "Move to Pro plan"}
        </button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" disabled={pending || isOwner} className={outlineBtn + " w-full"}>
              {user.suspended ? "Reactivate account" : "Suspend account"}
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {user.suspended ? `Reactivate ${user.name}?` : `Suspend ${user.name}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {user.suspended
                  ? "They can sign in and run agents again."
                  : `They can't sign in or run agents. Their ${user.agents} agents and ${user.creditsLeft} credits stay as they are. You can reactivate any time.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep as is</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => run(() => setUserSuspended(user.id, !user.suspended))}
              >
                {user.suspended ? "Reactivate" : "Suspend account"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => resetUserPassword(user.id))}
          className={outlineBtn + " w-full"}
        >
          Send password reset
        </button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              disabled={pending || isOwner}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#d03b3b]/40 px-5 py-2.5 text-sm font-medium text-[#d03b3b] transition-colors hover:bg-[#d03b3b]/5 disabled:opacity-50"
            >
              Delete account
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {user.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                The account, its agents, chats and runs are deleted for good. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep account</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  run(
                    () => deleteUser(user.id),
                    () => router.push("/admin/users"),
                  )
                }
              >
                Delete account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
