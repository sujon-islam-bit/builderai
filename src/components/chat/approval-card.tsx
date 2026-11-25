"use client";

import { CheckIcon, HandIcon, Loader2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/components/dashboard/action-errors";
import { decideApprovalWithOutcome } from "@/lib/actions/approvals";

export interface ApprovalOutcome {
  decision: "approved" | "rejected";
  status: string;
  output: string;
}

/**
 * Inline Approve/Reject card (item 10): shown in a chat when a run pauses
 * at a Human Approval step, so the decision happens where the user is
 * looking — the Inbox stays as the fallback for runs started elsewhere.
 * Deciding resumes the run immediately; `onDecided` lets the host chat
 * refresh itself (the agent chat reloads its messages, where the
 * continuation lands as a normal reply).
 */
export function ApprovalCard({
  approvalId,
  agentName,
  nodeLabel,
  question,
  previewText,
  showOutcome = false,
  onDecided,
}: {
  approvalId: string;
  agentName: string;
  nodeLabel: string;
  question: string;
  previewText: string;
  /** Build chat: show the finished run's output inside the card (no
   * separate reply message is created for build-chat runs). */
  showOutcome?: boolean;
  onDecided?: (outcome: ApprovalOutcome) => void;
}) {
  const [deciding, setDeciding] = useState<"approved" | "rejected" | null>(null);
  const [outcome, setOutcome] = useState<ApprovalOutcome | null>(null);

  const decide = async (decision: "approved" | "rejected") => {
    if (deciding || outcome) return;
    setDeciding(decision);
    try {
      const result = await decideApprovalWithOutcome(approvalId, decision);
      if (!result.ok) {
        toast.error("Could not save your decision", { description: result.error });
        return;
      }
      const done: ApprovalOutcome = { decision, status: result.status, output: result.output };
      setOutcome(done);
      onDecided?.(done);
    } catch (error) {
      toast.error("Could not save your decision", { description: actionErrorMessage(error) });
    } finally {
      setDeciding(null);
    }
  };

  return (
    <div className="rounded-xl border border-brand/40 bg-brand/5 p-3.5">
      <div className="flex items-center gap-2">
        <span className="inline-flex size-7 items-center justify-center rounded-lg bg-brand/15 text-brand">
          <HandIcon className="size-4" />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          Approval needed · {agentName}
        </p>
      </div>
      <p className="mt-2.5 text-sm">
        <span className="text-muted-foreground">{nodeLabel}: </span>
        {question}
      </p>
      {previewText.trim() && (
        <p className="mt-2 line-clamp-4 rounded-lg bg-background/70 px-3 py-2 text-[13px] whitespace-pre-wrap text-muted-foreground">
          {previewText}
        </p>
      )}
      {outcome ? (
        <div className="mt-3 grid gap-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            {outcome.decision === "approved" ? (
              <CheckIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XIcon className="size-4 text-red-600 dark:text-red-400" />
            )}
            {outcome.decision === "approved" ? "Approved — the run continued." : "Rejected — the run took the other path."}
          </p>
          {showOutcome && outcome.output.trim() && (
            <p className="line-clamp-5 text-[13px] whitespace-pre-wrap text-muted-foreground">{outcome.output}</p>
          )}
        </div>
      ) : (
        <>
          <p className="mt-2 text-[13px] text-muted-foreground">
            This run is paused here. Approve and it continues; reject and it takes the other path.
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" className="bg-brand text-brand-foreground hover:bg-brand/90" disabled={deciding !== null} onClick={() => decide("approved")}>
              {deciding === "approved" ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
              Approve
            </Button>
            <Button size="sm" variant="outline" disabled={deciding !== null} onClick={() => decide("rejected")}>
              {deciding === "rejected" ? <Loader2Icon className="animate-spin" /> : <XIcon />}
              Reject
            </Button>
            {deciding && <span className="self-center text-[13px] text-muted-foreground">Continuing the run…</span>}
          </div>
        </>
      )}
    </div>
  );
}
