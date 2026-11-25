"use client";

import { CheckIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { decideApproval } from "@/lib/actions/approvals";

/** Approve / Reject for one Inbox item. Deciding runs the continuation
 * right away, so the buttons show a "running" state until it finishes. */
export function ApprovalButtons({ approvalId }: { approvalId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approved" | "rejected") {
    setBusy(decision);
    setError(null);
    const result = await decideApproval(approvalId, decision);
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <div className="flex shrink-0 gap-2">
        <Button size="sm" disabled={busy !== null} onClick={() => void decide("approved")}>
          {busy === "approved" ? <LoaderCircleIcon className="size-4 animate-spin" /> : <CheckIcon className="size-4" />}
          {busy === "approved" ? "Running…" : "Approve"}
        </Button>
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void decide("rejected")}>
          {busy === "rejected" ? <LoaderCircleIcon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
          {busy === "rejected" ? "Running…" : "Reject"}
        </Button>
      </div>
      {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}
