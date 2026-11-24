import { getBilling } from "@/lib/admin/data";
import { connection } from "next/server";
import { AdminHeader, Card, Label, Pill, fmtDate, outlineBtn, tdCls, thCls } from "@/components/admin/ui";

export default async function AdminBillingPage() {
  await connection();
  const b = await getBilling();
  const webhookReady = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  const stats: [string, string, string][] = [
    ["MRR", `$${b.mrr.toLocaleString()}`, "This month"],
    ["Active Pro", b.proCount.toLocaleString(), "Subscribers"],
    ["Refunded payments", b.failedCount.toLocaleString(), "Packs taken back"],
  ];
  return (
    <div className="space-y-6">
      <AdminHeader
        eyebrow="Money"
        title="Billing"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={webhookReady ? "pink" : "outline"}>
              {webhookReady ? "Webhook connected" : "Webhook not connected"}
            </Pill>
            <a href="https://www.paddle.com" target="_blank" rel="noreferrer" className={outlineBtn}>
              Open Paddle
            </a>
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(([label, value, sub]) => (
          <Card key={label} className="p-5">
            <Label>{label}</Label>
            <p className="mt-2 text-[32px] leading-none font-semibold">{value}</p>
            <p className="mt-1.5 text-[13px] text-muted-foreground">{sub}</p>
          </Card>
        ))}
      </div>
      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Transactions</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className={thCls}>Date</th>
                <th className={thCls}>User</th>
                <th className={thCls}>Item</th>
                <th className={thCls}>Amount</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody>
              {b.transactions.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={5}>
                    <span className="text-muted-foreground">
                      No payments yet. Real payment setup (Paddle) comes after the customization phase.
                    </span>
                  </td>
                </tr>
              )}
              {b.transactions.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <td className={tdCls + " whitespace-nowrap"}>{fmtDate(t.at)}</td>
                  <td className={tdCls}>{t.userEmail}</td>
                  <td className={tdCls}>{t.item}</td>
                  <td className={tdCls}>${t.amount}</td>
                  <td className={tdCls}>
                    <Pill tone={t.status === "Paid" ? "pink" : "outline"}>{t.status}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
