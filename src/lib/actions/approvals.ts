"use server";

import { revalidatePath } from "next/cache";
import { resumeApproval } from "@/lib/approvals";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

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
