"use server";

import { assistantCredits, confirmCreditPurchase } from "@/lib/billing";
import { getCurrentUser } from "@/lib/session";

/**
 * The signed-in user's assistant credits, for the credits menu in the header.
 * Coming back from a credit-pack checkout, pass its session id: the pack is applied first
 * (only once it is paid, and never twice), so the number already includes it.
 */
export async function refreshCredits(paidSessionId?: string | null) {
  const user = await getCurrentUser();
  if (!user) return null;
  // Server Actions are public endpoints: only pass on something shaped like a Checkout session id.
  if (typeof paidSessionId === "string" && paidSessionId.startsWith("cs_")) {
    await confirmCreditPurchase(user.id, paidSessionId).catch((error: unknown) => {
      console.error("[billing] could not confirm the credit pack", error);
    });
  }
  return assistantCredits(user.id);
}
