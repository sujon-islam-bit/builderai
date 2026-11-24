"use client";

import { useEffect } from "react";
import { useBillingUser, type PlanId } from "@/lib/billing-store";

/** Copy the server plan into the client store for this user id. */
export function BillingHydrate({ userId, plan }: { userId: string | null; plan: PlanId }) {
  const setUser = useBillingUser((state) => state.setUser);
  useEffect(() => {
    setUser(userId, plan);
  }, [userId, plan, setUser]);
  return null;
}
