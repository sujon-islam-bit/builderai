"use server";

import { revalidatePath } from "next/cache";
import { resumeApproval } from "@/lib/approvals";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

export interface PendingApprovalSummary {
  id: string;
  agentName: string;
  nodeLabel: string;
  question: string;
  previewText: string;
}

/**
 * The pending approval of one agent-chat conversation, if any — the chat
 * renders it as an inline Approve/Reject card (item 10). Chat runs park
 * with their conversation id, so the card survives a page reload.
 */
export async function getPendingApprovalForConversation(
  conversationId: string,
): Promise<PendingApprovalSummary | null> {
  const user = await requireUser();
  const row = await prisma.approvalRequest.findFirst({
    where: { userId: user.id, conversationId, status: "pending" },
    orderBy: { createdAt: "desc" },
    select: { id: true, agentName: true, nodeLabel: true, question: true, previewText: true },
  });
  return row;
}

export type DecideWithOutcomeResult =
  | { ok: true; status: string; output: string }
  | { ok: false; error: string };

/**
 * Decide an approval and report how the run ended (its Run row's final
 * status + output). The build chat's inline card shows this outcome in
 * place; the agent chat instead reloads its messages, where the
 * continuation already landed as a normal reply.
 */
export async function decideApprovalWithOutcome(
  approvalId: string,
  decision: "approved" | "rejected",
): Promise<DecideWithOutcomeResult> {
  const user = await requireUser();
  const result = await resumeApproval(user.id, approvalId, decision);
  if (!result.ok) return result;
  revalidatePath("/inbox");
  revalidatePath("/executions");
  const row = await prisma.approvalRequest.findFirst({
    where: { id: approvalId, userId: user.id },
    select: { runId: true },
  });
  const run = row
    ? await prisma.run.findUnique({ where: { id: row.runId }, select: { status: true, output: true } })
    : null;
  return { ok: true, status: run?.status ?? "success", output: run?.output ?? "" };
}

/**
 * Approve or reject a paused run from the Inbox. The decision resumes the
 * run immediately (in this request) and the Inbox re-renders with the
 * outcome recorded.
 */
export async function decideApproval(approvalId: string, decision: "approved" | "rejected"): Promise<ActionResult> {
  const user = await requireUser();
  const result = await resumeApproval(user.id, approvalId, decision);
  revalidatePath("/inbox");
  revalidatePath("/executions");
  return result.ok ? { ok: true, data: undefined } : { ok: false, error: result.error };
}
