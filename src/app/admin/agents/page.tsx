import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { listAdminAgents } from "@/lib/admin/data";
import { listAllTemplates } from "@/lib/agents/all-templates";
import { AdminHeader, Card, Pill, tdCls, thCls } from "@/components/admin/ui";
import { AgentDisableButton, NewTemplateForm, TemplateDeleteButton, TemplatePublishToggle } from "@/components/admin/agent-tools";
import { cn } from "@/lib/utils";

const TABS: [string, string][] = [
  ["agents", "Agents"],
  ["templates", "Templates"],
  ["new", "New template"],
];

export default async function AdminAgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const tab = sp.tab ?? "agents";
  const [agents, templates, copied] = await Promise.all([
    listAdminAgents(),
    listAllTemplates(),
    prisma.agent.groupBy({ by: ["templateId"], _count: { _all: true } }),
  ]);
  const copiedCount = new Map(copied.map((c) => [c.templateId, c._count._all]));

  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Content" title="Agents & templates" />
      <div className="flex gap-1.5">
        {TABS.map(([value, label]) => (
          <Link
            key={value}
            href={`/admin/agents?tab=${value}`}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              tab === value ? "bg-brand text-brand-foreground" : "border hover:bg-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      {tab === "agents" && (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className={thCls}>Agent</th>
                  <th className={thCls}>Owner</th>
                  <th className={thCls}>Nodes</th>
                  <th className={thCls}>Runs</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls} />
                </tr>
              </thead>
              <tbody>
                {agents.length === 0 && (
                  <tr>
                    <td className={tdCls} colSpan={6}>
                      <span className="text-muted-foreground">No agents yet.</span>
                    </td>
                  </tr>
                )}
                {agents.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className={tdCls + " font-medium"}>{a.name}</td>
                    <td className={tdCls}>{a.ownerEmail}</td>
                    <td className={tdCls}>{a.nodes}</td>
                    <td className={tdCls}>{a.runs}</td>
                    <td className={tdCls}>
                      <Pill tone={a.disabled ? "outline" : "pink"}>{a.disabled ? "Disabled" : "Active"}</Pill>
                    </td>
                    <td className={tdCls + " text-right"}>
                      <AgentDisableButton agentId={a.id} disabled={a.disabled} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "templates" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col">
              <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                Template{t.custom ? " · Custom" : ""}
              </p>
              <h3 className="mt-2 text-lg font-semibold">{t.name}</h3>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{t.description}</p>
              <p className="mt-4 text-sm">Copied {(copiedCount.get(t.id) ?? 0).toLocaleString()} times</p>
              <div className="mt-3 flex items-center justify-between border-t pt-3">
                <TemplatePublishToggle templateId={t.id} name={t.name} published={t.published} />
                {t.custom && <TemplateDeleteButton templateId={t.id} name={t.name} />}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === "new" && (
        <Card>
          <NewTemplateForm agents={agents.map((a) => ({ id: a.id, name: `${a.name} — ${a.ownerEmail}` }))} />
        </Card>
      )}
    </div>
  );
}
