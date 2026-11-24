import "server-only";

import Stripe from "stripe";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

import { CREDIT_ALLOWANCE, creditPack, creditsLeft, FREE_AGENT_LIMIT, monthStartUtc, type BillingInterval } from "@/lib/billing-public";
import { getAdminSettingsCached } from "@/lib/admin/settings";
export { CREDIT_ALLOWANCE, FREE_AGENT_LIMIT };

/** Plan credit allowance: the admin panel's Plans page can override the code defaults. */
async function planAllowance(plan: "free" | "pro"): Promise<number> {
  try {
    const settings = await getAdminSettingsCached();
    const value = settings.planCredits?.[plan];
    return typeof value === "number" && value > 0 ? value : CREDIT_ALLOWANCE[plan];
  } catch {
    return CREDIT_ALLOWANCE[plan];
  }
}
export type { BillingInterval };

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export function priceIdFor(interval: BillingInterval) {
  return interval === "year" ? process.env.STRIPE_PRICE_PRO_YEARLY : process.env.STRIPE_PRICE_PRO_MONTHLY;
}
// ── Assistant credits ──
//
// Every reply that costs a credit gets a row in `credit_usage`. That table is kept
// apart from the chats on purpose: deleting a chat or an agent never gives credits back.
//
// A run takes its credit *before* it starts (reserveCredit) and either keeps it
// (chargeCredit) or hands it back when Claude never answered (refundCredit).

/** The credit a run is holding. */
export type CreditReservation = { usageId: string; userId: string; source: "plan" | "pack" };

/** Monthly-allowance replies used since the 1st (UTC). Purchased ("pack") credits are tracked on the user. */
function planCreditsUsed(db: Pick<Prisma.TransactionClient, "creditUsage">, userId: string) {
  return db.creditUsage.count({ where: { userId, source: "plan", createdAt: { gte: monthStartUtc() } } });
}
async function outOfCreditsMessage(plan: "free" | "pro") {
  const [proAllowanceN, freeAllowanceN] = await Promise.all([planAllowance("pro"), planAllowance("free")]);
  const proAllowance = proAllowanceN.toLocaleString("en-US");
  return plan === "pro"
    ? `You've used this month's ${proAllowance} assistant replies. Buy a credit pack from the credits menu to keep going.`
    : `You've used all ${freeAllowanceN} free assistant replies this month. They reset on the 1st, or upgrade to Pro for ${proAllowance} a month.`;
}

/** Remaining assistant credits for this UTC month, plus purchased credits that do not reset. */
export async function assistantCredits(userId: string): Promise<{
  plan: "free" | "pro";
  total: number;
  remaining: number;
  bonus: number;
}> {
  const [user, used] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, bonusCredits: true } }),
    planCreditsUsed(prisma, userId),
  ]);
  const plan = user?.plan === "pro" ? "pro" : "free";
  const total = await planAllowance(plan);
  const bonus = user?.bonusCredits ?? 0;
  return { plan, total, bonus, remaining: creditsLeft(total, used) + bonus };
}
/**
 * Before a run: takes one credit, or explains why there is none left.
 * The monthly allowance is used first, then purchased credits. A per-user database
 * lock makes "check, then take" a single step, so two tabs (or two servers) can't
 * both spend the last credit.
 */
export async function reserveCredit(userId: string): Promise<{ ok: true; reservation: CreditReservation } | { ok: false; error: string }> {
  return prisma.$transaction(
    async (tx) => {
      // Held until this transaction ends. Other users are never blocked.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`credits:${userId}`}))`;
      const user = await tx.user.findUnique({ where: { id: userId }, select: { plan: true } });
      const plan = user?.plan === "pro" ? "pro" : "free";
      let source: CreditReservation["source"] = "plan";
      if ((await planCreditsUsed(tx, userId)) >= (await planAllowance(plan))) {
        // Allowance used up: spend a purchased credit if there is one (never below zero).
        const spent = await tx.user.updateMany({
          where: { id: userId, bonusCredits: { gt: 0 } },
          data: { bonusCredits: { decrement: 1 } },
        });
        if (spent.count === 0) return { ok: false as const, error: await outOfCreditsMessage(plan) };
        source = "pack";
      }
      const usage = await tx.creditUsage.create({ data: { userId, source } });
      return { ok: true as const, reservation: { usageId: usage.id, userId, source } };
    },
    // Hosted databases can be slow to answer; don't let a busy moment cancel the
    // reservation.
    { maxWait: 10_000, timeout: 20_000 },
  );
}
/** After a run that answered: keep the credit and note which chat it paid for. */
export async function chargeCredit(reservation: CreditReservation, conversationId: string) {
  await prisma.creditUsage.updateMany({ where: { id: reservation.usageId }, data: { conversationId } });
}
/** After a run that failed before Claude answered: give the credit back. Safe to call twice. */
export async function refundCredit(reservation: CreditReservation) {
  const removed = await prisma.creditUsage.deleteMany({ where: { id: reservation.usageId } });
  if (removed.count > 0 && reservation.source === "pack") {
    await prisma.user.update({ where: { id: reservation.userId }, data: { bonusCredits: { increment: 1 } } });
  }
}
/** Idempotent. A repeated session id does not add the pack twice. */
export async function grantCreditPack(userId: string, sessionId: string, credits: number, paymentIntentId: string | null) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.creditPurchase.create({
        data: { userId, sessionId, credits, paymentIntentId: paymentIntentId ?? undefined },
      });
      await tx.user.update({ where: { id: userId }, data: { bonusCredits: { increment: credits } } });
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") return;
    throw error;
  }
}
/** Stripe fields hold either an id or the expanded object. */
export function idOf(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : (value?.id ?? null);
}

/** The user a Checkout session was created for (our checkout route sets both fields). */
function sessionOwner(session: Stripe.Checkout.Session) {
  return session.client_reference_id ?? session.metadata?.userId ?? null;
}

/** What a pack is still worth after refunds: the refunded share of its price comes off, rounded down. */
function creditsAfterRefunds(credits: number, charge: Pick<Stripe.Charge, "amount" | "amount_refunded">) {
  if (charge.amount <= 0) return credits;
  return credits - Math.floor((credits * Math.min(charge.amount_refunded, charge.amount)) / charge.amount);
}

/** Apply a paid credit-pack Checkout session for this user. Ignores anyone else's session. */
export async function confirmCreditPurchase(userId: string, sessionId: string) {
  const stripe = getStripe();
  if (!stripe) return false;
  // The charge comes along so a refund that landed before this grant is already taken off.
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.latest_charge"] });
  if (session.metadata?.kind !== "credits" || sessionOwner(session) !== userId) return false;
  // "complete" is not enough: bank debits complete while unpaid and settle days later
  // (checkout.session.async_payment_succeeded). Only grant money that has arrived.
  if (session.payment_status !== "paid") return false;
  const pack = creditPack(session.metadata.pack ?? "");
  if (!pack) return false;
  const paymentIntent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const latestCharge = paymentIntent?.latest_charge;
  const charge = latestCharge && typeof latestCharge === "object" ? latestCharge : null;
  const credits = charge ? creditsAfterRefunds(pack.credits, charge) : pack.credits;
  await grantCreditPack(userId, session.id, credits, idOf(session.payment_intent));
  return true;
}
type PackPurchase = { id: string; userId: string; credits: number; refunded: boolean };

/**
 * Lower what a credit pack still adds to the balance to `keep`, and take the difference off
 * the user.
 * The row's `credits` always holds what the pack currently gives, so this is safe to repeat:
 * a retried or older event asks for the same or a higher `keep` and changes nothing.
 */
async function takeBackPackCredits(purchase: PackPurchase, keep: number) {
  const target = Math.max(0, keep);
  // `refunded` marks a pack with nothing left. Rows from the old logic set it on any refund, so skip those too.
  if (purchase.refunded || target >= purchase.credits) return;
  await prisma.$transaction(async (tx) => {
    // Compare-and-set on the value we read. If a parallel webhook changed the row first, throw:
    // the route answers 500 and Stripe retries with fresh numbers.
    const claimed = await tx.creditPurchase.updateMany({
      where: { id: purchase.id, credits: purchase.credits, refunded: false },
      data: { credits: target, refunded: target === 0 },
    });
    if (claimed.count === 0) throw new Error(`Credit purchase ${purchase.id} changed while taking credits back.`);
    await tx.user.update({
      where: { id: purchase.userId },
      data: { bonusCredits: { decrement: purchase.credits - target } },
    });
    // Credits already spent cannot be taken back, so the balance stops at zero.
    await tx.user.updateMany({ where: { id: purchase.userId, bonusCredits: { lt: 0 } }, data: { bonusCredits: 0 } });
  });
}

/** The purchase row of a granted credit pack, or null for any other payment. */
async function packPurchaseFor(paymentIntentId: string | null) {
  if (!paymentIntentId) return null;
  return prisma.creditPurchase.findUnique({ where: { paymentIntentId } });
}

/**
 * charge.refunded fires for full and partial refunds; `amount_refunded` is the running total.
 * A granted credit pack keeps only the unrefunded share of its credits. Any other charge is a
 * subscription invoice (or a pack not granted yet, whose grant subtracts the refund itself):
 * a refund does not end a subscription, so the plan is re-read from Stripe, never switched off.
 */
export async function applyChargeRefund(stripe: Stripe, charge: Stripe.Charge) {
  const purchase = await packPurchaseFor(idOf(charge.payment_intent));
  if (purchase) {
    // Work from the pack's original size: the row only remembers what is left.
    const session = await stripe.checkout.sessions.retrieve(purchase.sessionId);
    const original = creditPack(session.metadata?.pack ?? "")?.credits ?? purchase.credits;
    await takeBackPackCredits(purchase, creditsAfterRefunds(original, charge));
    return;
  }
  const customerId = idOf(charge.customer);
  if (customerId) await syncCustomerPlan(stripe, customerId);
}
/**
 * charge.dispute.created and radar.early_fraud_warning.created. Neither object carries the customer,
 * so read it (and the payment intent) from the charge. A credit pack loses what it still gives;
 * a subscription charge only re-reads the plan, because Stripe keeps billing until you cancel.
 *
 * A won dispute does not give credits back automatically. Doing that exactly needs a record of how
 * many credits the dispute really removed (the balance may already have been below the pack size),
 * and the schema has no column for it. Re-grant by hand when you win one.
 */
export async function applyChargeDispute(stripe: Stripe, chargeRef: string | Stripe.Charge) {
  const charge = typeof chargeRef === "string" ? await stripe.charges.retrieve(chargeRef) : chargeRef;
  const purchase = await packPurchaseFor(idOf(charge.payment_intent));
  if (purchase) {
    await takeBackPackCredits(purchase, 0);
  }
  const customerId = idOf(charge.customer);
  if (customerId) await syncCustomerPlan(stripe, customerId);
}


/** Returns an error string when an account is at its agent cap.
 *  Caps come from the admin panel's Plan limits (code defaults as fallback;
 *  a Pro cap of 0 means no cap). */
export async function agentLimitError(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  let freeCap = FREE_AGENT_LIMIT;
  let proCap = 0;
  try {
    const settings = await getAdminSettingsCached();
    if (settings.limits.maxAgentsFree > 0) freeCap = settings.limits.maxAgentsFree;
    proCap = settings.limits.maxAgentsPro;
  } catch {
    // Settings unavailable: code defaults apply.
  }
  const count = await prisma.agent.count({ where: { userId } });
  if (user?.plan === "pro") {
    if (proCap > 0 && count >= proCap) return `Pro includes ${proCap} agents on this workspace.`;
    return null;
  }
  if (count < freeCap) return null;
  return `Free includes ${freeCap} agents. Upgrade to Pro for unlimited.`;
}


/** Only these subscription states unlock Pro. past_due, unpaid, incomplete, paused and canceled do not. */
export function unlocksPro(subscription: Stripe.Subscription) {
  return subscription.status === "active" || subscription.status === "trialing";
}
/** Store Pro while the customer has ANY active or trialing subscription, Free otherwise, and return
 * the subscriptions it looked at. It re-reads Stripe every time, so webhook order, retries, or an
 * old success URL can never leave a stale plan behind.
 */
export async function syncCustomerPlan(stripe: Stripe, customerId: string) {
  // Without a `status` filter Stripe lists every subscription that is not canceled, across all pages.
  const subscriptions = await stripe.subscriptions.list({ customer: customerId, limit: 100 }).autoPagingToArray({ limit: 1000 });
  const live = subscriptions.find(unlocksPro) ?? null;
  await prisma.user.updateMany({
    where: { stripeCustomerId: customerId },
    data: { plan: live ? "pro" : "free", stripeSubscriptionId: live?.id ?? null },
  });
  return subscriptions;
}

/** Re-read this user's plan from Stripe. */
export async function syncPlan(userId: string) {
  const stripe = getStripe();
  if (!stripe) return false;
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { stripeCustomerId: true } });
  if (!row?.stripeCustomerId) return false;
  await syncCustomerPlan(stripe, row.stripeCustomerId);
  return true;
}

/** Link a finished subscription Checkout's customer to the user, then derive the plan from Stripe. */
export async function applySubscriptionCheckout(stripe: Stripe, userId: string, session: Stripe.Checkout.Session) {
  const customerId = idOf(session.customer);
  if (!customerId) return false;
  await prisma.user.updateMany({ where: { id: userId }, data: { stripeCustomerId: customerId } });
  // All of the customer's subscriptions, not just this session's: an old success URL
  // (for a since-canceled subscription) must not undo a newer one.
  const subscriptions = await syncCustomerPlan(stripe, customerId);
  return subscriptions.some(unlocksPro);
}

/** Called from the success URL. Ignores a session that belongs to someone else. */
export async function confirmCheckout(userId: string, sessionId: string) {
  const stripe = getStripe();
  if (!stripe) return false;
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.mode !== "subscription" || session.status !== "complete" || sessionOwner(session) !== userId) return false;
  return applySubscriptionCheckout(stripe, userId, session);
}

/** Stripe's "No such _" error: the object was deleted, or it was created with other API keys (test vs live). */
function isMissingResource(error: unknown) {
  return error instanceof Stripe.errors.StripeError && error.code === "resource_missing";
}

/**
 * The user's Stripe customer id, or null when Stripe no longer has it. A stored id that Stripe
 * reports missing or deleted is cleared together with the plan it unlocked (no subscription
 * can live on it), so checkout creates a fresh customer instead of failing forever.
 */
export async function liveCustomerId(stripe: Stripe, userId: string) {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { stripeCustomerId: true } });
  if (!row?.stripeCustomerId) return null;
  try {
    const customer = await stripe.customers.retrieve(row.stripeCustomerId);
    if (!customer.deleted) return customer.id;
  } catch (error) {
    if (!isMissingResource(error)) throw error;
  }
  await prisma.user.updateMany({
    where: { id: userId },
    data: { plan: "free", stripeCustomerId: null, stripeSubscriptionId: null },
  });
  return null;
}
