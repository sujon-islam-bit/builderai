import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  applyChargeDispute,
  applyChargeRefund,
  applySubscriptionCheckout,
  confirmCreditPurchase,
  getStripe,
  idOf,
  syncCustomerPlan,
} from "@/lib/billing";

/**
 * Stripe webhook. Each handler either re-reads Stripe or is idempotent, so retries and
 * out-of-order delivery are safe. A thrown error answers 500 and Stripe retries the event.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  switch (event.type) {
    // A finished Checkout. Bank debits finish unpaid and come back as async_payment_succeeded once paid.
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      const userId = session.client_reference_id ?? session.metadata?.userId;
      if (!userId) break;
      if (session.metadata?.kind === "credits") {
        await confirmCreditPurchase(userId, session.id); // grants only when payment_status is "paid"
      } else if (session.mode === "subscription") {
        await applySubscriptionCheckout(stripe, userId, session);
      }
      break;
    }
    case "checkout.session.async_payment_failed": {
      // The bank debit failed. A pack was never granted (it waits for "paid"); a subscription re-reads the plan.
      const session = event.data.object;
      const customerId = idOf(session.customer);
      if (session.mode === "subscription" && customerId) await syncCustomerPlan(stripe, customerId);
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "invoice.payment_failed": {
      // Pro means "any active or trialing subscription", so look at all of them rather than this one.
      const customerId = idOf(event.data.object.customer);
      if (customerId) await syncCustomerPlan(stripe, customerId);
      break;
    }
    case "charge.refunded":
      await applyChargeRefund(stripe, event.data.object);
      break;
    case "charge.dispute.created":
    case "radar.early_fraud_warning.created":
      await applyChargeDispute(stripe, event.data.object.charge);
      break;
    default:
      break;
  }

  return NextResponse.json({ received: true });
}
