/** Prices shown on the page. The charged amount is the Stripe Price behind the env ids. */
export const FREE_AGENT_LIMIT = 3;

/** Monthly assistant replies included with each plan. One reply spends one credit. */
export const CREDIT_ALLOWANCE = { free: 100, pro: 2000 } as const;

/** One-time packs for Pro. Charged with Checkout `price_data`, not a subscription price. */
export const CREDIT_PACKS = [
  { id: "1000", credits: 1000, cents: 1000, label: "1,000", price: "$10" },
  { id: "5000", credits: 5000, cents: 4000, label: "5,000", price: "$40" },
  { id: "20000", credits: 20000, cents: 12000, label: "20,000", price: "$120" },
] as const;

export type CreditPackId = (typeof CREDIT_PACKS)[number]["id"];

export function creditPack(id: string) {
  return CREDIT_PACKS.find((pack) => pack.id === id) ?? null;
}

export function creditsLeft(total: number, used: number) {
  return Math.max(0, total - used);
}

/** First instant of the current calendar month, UTC. Included credits reset then. */
export function monthStartUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export const PRO_MONTH = 19;
export const PRO_YEAR_PER_MONTH = 15;

export function yearTotal(perMonth: number) {
  return perMonth * 12;
}

/** Percent saved by paying the yearly rate instead of twelve monthly bills. */
export function discountPercent(monthly: number, yearlyPerMonth: number) {
  const full = yearTotal(monthly);
  if (full <= 0) return 0;
  return Math.round(((full - yearTotal(yearlyPerMonth)) / full) * 100);
}

export const YEARLY_DISCOUNT = discountPercent(PRO_MONTH, PRO_YEAR_PER_MONTH);

export const PRO_PRICES = {
  month: { amount: PRO_MONTH, label: `$${PRO_MONTH}`, suffix: "/month" },
  year: {
    amount: PRO_YEAR_PER_MONTH,
    label: `$${PRO_YEAR_PER_MONTH}`,
    suffix: "/month",
    billed: `Billed $${yearTotal(PRO_YEAR_PER_MONTH)} a year`,
  },
} as const;

export type BillingInterval = "month" | "year";
