import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsHeader } from "@/components/settings/settings-ui";
import { ByokForm } from "@/components/settings/byok-form";
import { assistantCredits } from "@/lib/billing";
import { CREDIT_PACKS, PRO_MONTH, PRO_YEAR_PER_MONTH } from "@/lib/billing-public";
import { getByokInfo } from "@/lib/byok";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Credits & billing", robots: { index: false, follow: false } };

export default async function BillingPage() {
  const user = await requireUser();
  const [credits, byok] = await Promise.all([assistantCredits(user.id), getByokInfo(user.id)]);
  return (
    <div>
      <SettingsHeader
        title="Credits & billing"
        plain="Credits pay for runs: 1 credit per chat reply or workflow run. Failed runs are refunded."
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            Your balance
            <Badge variant="secondary" className="capitalize">
              {credits.plan} plan
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-3xl font-semibold">
            {credits.remaining} <span className="text-base font-normal text-muted-foreground">credits left</span>
          </p>
          <p className="text-sm text-muted-foreground">
            Plan allowance: {credits.total} credits. Purchased pack credits: {credits.bonus} — pack credits
            never expire and are used after the plan allowance.
          </p>
          {credits.plan === "free" ? (
            <p className="text-sm text-muted-foreground">
              Pro is ${PRO_MONTH}/month (${PRO_YEAR_PER_MONTH}/month billed yearly): 2,000 credits a month,
              unlimited agents and the better model. Upgrading opens when payments launch.
            </p>
          ) : null}
        </CardContent>
      </Card>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Credit packs</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {CREDIT_PACKS.map((pack) => (
            <div key={pack.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium">{pack.credits.toLocaleString()} credits</p>
                <p className="text-sm text-muted-foreground">One-time pack — added on top of your plan.</p>
              </div>
              <p className="text-sm font-medium">{pack.price}</p>
            </div>
          ))}
          <p className="pt-3 text-xs text-muted-foreground">
            Buying opens when payments launch (Paddle). Until then, runs with your own key below cost no
            credits at all.
          </p>
        </CardContent>
      </Card>
      <div className="mt-4">
        <ByokForm initial={byok} />
      </div>
    </div>
  );
}
