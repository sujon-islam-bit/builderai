"use server";

import { assistantCredits } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export interface SidebarInfo {
  name: string;
  role: string;
  creditsLeft: number;
  pendingApprovals: number;
}

/** The app sidebar's bottom block + Inbox badge: user name, credits left, pending approvals. */
export async function getSidebarInfo(): Promise<SidebarInfo> {
  const user = await requireUser();
  const [credits, pendingApprovals, row] = await Promise.all([
    assistantCredits(user.id),
    prisma.approvalRequest.count({ where: { userId: user.id, status: "pending" } }),
    prisma.user.findUnique({ where: { id: user.id }, select: { name: true, role: true } }),
  ]);
  return {
    name: row?.name ?? user.name ?? "Account",
    role: row?.role ?? "user",
    creditsLeft: credits.remaining,
    pendingApprovals,
  };
}
