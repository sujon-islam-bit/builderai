import { NextResponse } from "next/server";
import { getStripe, liveCustomerId } from "@/lib/billing";
import { getCurrentUser } from "@/lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });

  try {
    // Also clears a stored customer that Stripe no longer has (deleted, or made with other API keys).
    const customerId = await liveCustomerId(stripe, user.id);
    if (!customerId) {
      return NextResponse.json({ error: "There is no billing account for this user yet. Upgrade to Pro first." }, { status: 400 });
    }
    const origin = new URL(request.url).origin;
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/dashboard`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    // For example: the customer portal has not been saved in this Stripe mode yet.
    console.error("[billing] portal failed", error);
    return NextResponse.json({ error: "Stripe could not open billing. Try again in a moment." }, { status: 502 });
  }
}
