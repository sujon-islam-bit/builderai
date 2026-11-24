"use client";

import { toast } from "sonner";

type BillingReply = { url?: string; error?: string; portal?: boolean };

/**
 * POST to one of our billing routes and follow the Stripe Checkout or Customer Portal URL
 * it returns.
 * Never throws: every failure becomes a toast. Resolves true when the browser is leaving
 * for Stripe.
 */
export async function openStripe(path: string, body?: object): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    toast.error("Could not reach the server. Check your connection and try again.");
    return false;
  }
  // A route that crashed answers with an empty body, so JSON is not guaranteed.
  const data = (await response.json().catch(() => ({}))) as BillingReply;
  if (response.ok && data.url) {
    window.location.assign(data.url);
    return true;
  }
  toast.error(data.error ?? "Could not open Stripe. Try again in a moment.", {
    // Checkout answers 409 + `portal` when the account already has a subscription.
    action: data.portal ? { label: "Manage billing", onClick: () => void openStripe("/api/billing/portal") } : undefined,
  });
  return false;
}
