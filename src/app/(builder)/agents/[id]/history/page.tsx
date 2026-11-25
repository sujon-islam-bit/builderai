import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HistoryView } from "@/components/builder/history-view";
import { getAgentForUser } from "@/lib/agents/data";
import { createDefaultGraph } from "@/lib/agents/defaults";
import { parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { versionLabel } from "@/lib/versions";

export const metadata: Metadata = { title: "Version history" };

/** Version history (n8n-style): a read-only canvas of the picked snapshot plus the
 *  version list / publish timeline. Reads params + search params + session, so it
 *  streams behind Suspense. */
async function HistoryLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string; tab?: string }>;
}) {
  const { id } = await params;
  const { v, tab } = await searchParams;
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, id);
  if (!agent) notFound();

  const rows = await prisma.agentVersion.findMany({
    where: { agentId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, kind: true, createdAt: true },
  });
  const versions = rows.map((row) => ({
    id: row.id,
    label: versionLabel(row.id),
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
  }));

  let selectedId = "current";
  let selectedGraph = parseAgentGraph(agent.graph) ?? createDefaultGraph();
  if (v && rows.some((row) => row.id === v)) {
    const version = await prisma.agentVersion.findFirst({ where: { id: v, agentId: id } });
    const graph = version ? parseAgentGraph(version.graph) : null;
    if (graph) {
      selectedId = v;
      selectedGraph = graph;
    }
  }

  return (
    <HistoryView
      agent={{ id: agent.id, name: agent.name, published: agent.published, updatedAt: agent.updatedAt.toISOString() }}
      authorName={user.name || "You"}
      versions={versions}
      selectedId={selectedId}
      selectedGraph={selectedGraph}
      tab={tab === "timeline" ? "timeline" : "versions"}
    />
  );
}

export default function AgentHistoryPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string; tab?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <HistoryLoader {...props} />
    </Suspense>
  );
}
