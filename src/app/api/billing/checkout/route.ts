import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, liveCustomerId, priceIdFor, syncCustomerPlan, type BillingInterval } from "@/lib/billing";
import { creditPack } from "@/lib/billing-public";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, type CurrentUser } from "@/lib/session";

/** A subscription in one of these states still bills (or is retrying the card): manage it in the portal instead. */
const ALREADY_SUBSCRIBED = new Set(["active", "trialing", "past_due"]);

/** Reuse the user's Stripe customer, or create one (also when Stripe no longer has the stored id). */
async function customerFor(stripe: Stripe, user: CurrentUser) {
  const existing = await liveCustomerId(stripe, user.id);
  if (existing) return existing;
  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: user.id },
  });
  await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before you subscribe." }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { interval?: string; pack?: string } | null;
  const origin = new URL(request.url).origin;
  try {
    if (body?.pack) {
      const pack = creditPack(body.pack);
      if (!pack) return NextResponse.json({ error: "Unknown credit pack." }, { status: 400 });
      const row = await prisma.user.findUnique({ where: { id: user.id }, select: { plan: true } });
      // liveCustomerId also resets the plan when Stripe no longer has the customer behind it.
      const customerId = row?.plan === "pro" ? await liveCustomerId(stripe, user.id) : null;
      if (!customerId) return NextResponse.json({ error: "Credit packs are for Pro accounts." }, { status: 403 });
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: customerId,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: pack.cents,
              product_data: { name: `${pack.label} assistant credits` },
            },
          },
        ],
        success_url: `${origin}/assistant?credits=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/assistant`,
        client_reference_id: user.id,
        metadata: { userId: user.id, kind: "credits", pack: pack.id },
        payment_intent_data: { metadata: { userId: user.id, kind: "credits", pack: pack.id } },
      });
      if (!session.url) return NextResponse.json({ error: "Stripe did not return a checkout URL." }, { status: 502 });
      return NextResponse.json({ url: session.url });
    }

    const interval: BillingInterval = body?.interval === "year" ? "year" : "month";
    const price = priceIdFor(interval);
    if (!price) return NextResponse.json({ error: "The Pro price is not configured." }, { status: 503 });

    const customerId = await customerFor(stripe, user);
    // One subscription per account: a second checkout would bill twice. Re-reading Stripe here
    // also repairs a plan that a missed webhook left on Free.
    const subscriptions = await syncCustomerPlan(stripe, customerId);
    if (subscriptions.some((subscription) => ALREADY_SUBSCRIBED.has(subscription.status))) {
      return NextResponse.json(
        { error: "This account already has a Pro subscription. Change the plan or the card in Manage billing.", portal: true },
        { status: 409 },
      );
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price, quantity: 1 }],
      success_url: `${origin}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pricing?checkout=cancel`,
      client_reference_id: user.id,
      metadata: { userId: user.id },
      subscription_data: { metadata: { userId: user.id } },
    });
    if (!session.url) return NextResponse.json({ error: "Stripe did not return a checkout URL." }, { status: 502 });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    // Bad keys, a wrong price id, Stripe being down: keep the details in the server log.
    console.error("[billing] checkout failed", error);
    return NextResponse.json({ error: "Stripe could not start checkout. Try again in a moment." }, { status: 502 });
  }
}
