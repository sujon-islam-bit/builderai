import type { Metadata } from "next";
import { Suspense } from "react";
import { BillingHydrate } from "@/components/billing-hydrate";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { Skeleton } from "@/components/ui/skeleton";
import { confirmCheckout, syncPlan } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free includes 3 agents. Pro is $19 a month, or $15 a month billed yearly, and removes the limit.",
  alternates: { canonical: "/pricing" },
};

/** Session, checkout confirm, and the plan row are request data, so they stream behind Suspense. */
async function Pricing({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; session_id?: string; choose?: string }>;
}) {
  const { checkout, session_id: sessionId, choose } = await searchParams;
  const session = await getCurrentUser();
  if (session && checkout === "success") {
    await (sessionId ? confirmCheckout(session.id, sessionId) : syncPlan(session.id)).catch(() => false);
  }
  const row = session ? await prisma.user.findUnique({ where: { id: session.id }, select: { plan: true } }) : null;
  const plan = row?.plan === "pro" ? "pro" : "free";
  const notice =
    checkout === "cancel"
      ? "Checkout was canceled. No charge was made. This account stays on Free."
      : choose === "1"
        ? "New accounts start on Free. Stay on Free, or upgrade to Pro."
        : undefined;

  return (
    <>
      <BillingHydrate userId={session?.id ?? null} plan={plan} />
      <section className="px-4 pt-14 sm:pt-16">
        <PricingPlans plan={plan} signedIn={Boolean(session)} choosing={choose === "1"} justPaid={checkout === "success"} notice={notice} />
      </section>
    </>
  );
}

function PricingSkeleton() {
  return (
    <section className="px-4 pt-14 sm:pt-16" aria-busy="true" aria-label="Loading plans">
      <div className="mx-auto w-full max-w-5xl px-4 pb-20">
        <Skeleton className="mx-auto h-12 w-64" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-[540px] rounded-3xl" />
          <Skeleton className="h-[540px] rounded-3xl" />
          <Skeleton className="h-[540px] rounded-3xl" />
        </div>
      </div>
    </section>
  );
}

export default function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; session_id?: string; choose?: string }>;
}) {
  return (
    <Suspense fallback={<PricingSkeleton />}>
      <Pricing searchParams={searchParams} />
    </Suspense>
  );
}
