import "server-only";

import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, type CurrentUser } from "@/lib/session";

export interface AdminUser extends CurrentUser {
  role: string;
}

/**
 * The admin panel is the owner's back room: signed-out visitors go to
 * sign-in; signed-in non-admins get a plain 404, as if /admin did not
 * exist. Only `owner` and `support` roles pass.
 */
export async function requireAdmin(): Promise<AdminUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?reauth=1");
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });
  if (!row || (row.role !== "owner" && row.role !== "support")) notFound();
  return { ...user, role: row.role };
}

/** For server actions: same check, but throws instead of redirecting. */
export async function assertAdmin(): Promise<AdminUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });
  if (!row || (row.role !== "owner" && row.role !== "support")) {
    throw new Error("Not allowed");
  }
  return { ...user, role: row.role };
}
