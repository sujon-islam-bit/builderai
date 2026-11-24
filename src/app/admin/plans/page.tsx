import { prisma } from "@/lib/prisma";
import { connection } from "next/server";
import { getAdminSettings } from "@/lib/admin/settings";
import { PRO_MONTH, PRO_YEAR_PER_MONTH } from "@/lib/billing-public";
import { AdminHeader, Card, Label, tdCls, thCls } from "@/components/admin/ui";
import { NewPlanForm, PlanCreditsEditor } from "@/components/admin/plans-editor";

export default async function AdminPlansPage() {
  await connection();
  const [settings, freeCount, proCount] = await Promise.all([
    getAdminSettings(),
    prisma.user.count({ where: { plan: "free" } }),
    prisma.user.count({ where: { plan: "pro" } }),
  ]);
  const costs: [string, string][] = [
    ["Agent run (base)", "1 credit per reply"],
    ["Tool call", "Included in the run"],
    ["Model: Gemini", "1 credit per reply"],
    ["Model: Claude / OpenAI", "1 credit per reply"],
  ];
  return (
    <div className="space-y-6">
      <AdminHeader
        eyebrow="Billing"
        title="Plans & credits"
        action={<NewPlanForm existing={settings.customPlans} />}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label>Free</Label>
              <p className="mt-2 text-[32px] leading-none font-semibold">$0</p>
            </div>
            <p className="text-sm text-muted-foreground">{freeCount.toLocaleString()} users</p>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {settings.planCredits.free} credits, one-time at signup · No payment
          </p>
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label>Pro</Label>
              <p className="mt-2 text-[32px] leading-none font-semibold">
                ${PRO_MONTH} <span className="text-base font-normal text-muted-foreground">/ mo</span>
              </p>
            </div>
            <p className="text-sm text-muted-foreground">{proCount.toLocaleString()} users</p>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {settings.planCredits.pro.toLocaleString()} credits / month · ${PRO_YEAR_PER_MONTH}/mo billed yearly · Sold via Paddle
          </p>
        </Card>
        {settings.customPlans.map((plan) => (
          <Card key={plan.name}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <Label>{plan.name}</Label>
                <p className="mt-2 text-[32px] leading-none font-semibold">
                  ${plan.price} <span className="text-base font-normal text-muted-foreground">/ mo</span>
                </p>
              </div>
              <p className="text-sm text-muted-foreground">Not on sale yet</p>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {plan.credits.toLocaleString()} credits / month · Goes on sale when Paddle is connected
            </p>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="text-lg font-semibold">Edit plan credits</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          These numbers are live: the credit checks use them right away.
        </p>
        <PlanCreditsEditor free={settings.planCredits.free} pro={settings.planCredits.pro} />
      </Card>

      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Credit costs</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>Action</th>
                <th className={thCls}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {costs.map(([action, cost]) => (
                <tr key={action} className="border-b last:border-0">
                  <td className={tdCls}>{action}</td>
                  <td className={tdCls}>{cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
