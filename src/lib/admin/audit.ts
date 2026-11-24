import "server-only";

import { prisma } from "@/lib/prisma";

/** Every admin action writes one audit row (Team & audit log page). */
export async function logAdminAction(
  adminId: string,
  action: string,
  target: string,
  opts?: { creditDelta?: number; targetUserId?: string },
): Promise<void> {
  await prisma.adminAudit.create({
    data: {
      adminId,
      action,
      target,
      creditDelta: opts?.creditDelta ?? null,
      targetUserId: opts?.targetUserId ?? null,
    },
  });
}
