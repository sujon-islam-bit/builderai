"use client";

import { create } from "zustand";

export type PlanId = "free" | "pro";

type BillingUser = {
  userId: string | null;
  plan: PlanId;
  /** Replace the signed-in user. A null id clears the store back to Free. */
  setUser: (userId: string | null, plan: PlanId) => void;
};

export const useBillingUser = create<BillingUser>()((set) => ({
  userId: null,
  plan: "free",
  setUser: (userId, plan) => set({ userId, plan: plan === "pro" ? "pro" : "free" }),
}));
