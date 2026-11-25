import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EvaluationsView, type EvaluationRunSummary, type EvaluationRunView } from "@/components/builder/evaluations-view";
import { getAgentForUser } from "@/lib/agents/data";
import { parseAgentGraph, type EvaluationNodeData, type EvaluationtriggerNodeData } from "@/lib/agents/schema";
import type { EvaluationResultRow } from "@/lib/actions/evaluations";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Evaluations" };

/**
 * Evaluations tab (n8n-style, item 9): setup checklist derived from the
 * canvas (Evaluation Trigger? Set Outputs? Set Metrics?) plus the saved
 * results of past evaluation runs. Reads params + session, so it streams
 * behind Suspense like the history page.
 */
async function EvaluationsLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  const { id } = await params;
  const { run } = await searchParams;
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, id);
  if (!agent) notFound();

  const graph = parseAgentGraph(agent.graph);
  const trigger = graph?.nodes.find((n) => n.type === "evaluationtrigger");
  const triggerData = trigger ? (trigger.data as EvaluationtriggerNodeData) : null;
  const evalOps = (graph?.nodes ?? [])
    .filter((n) => n.type === "evaluation")
    .map((n) => (n.data as EvaluationNodeData).operation);

  let tableName: string | null = null;
  let rowCount = 0;
  if (triggerData?.tableId) {
    const table = await prisma.dataTable.findFirst({
      where: { id: triggerData.tableId, userId: user.id },
      select: { name: true, _count: { select: { rows: true } } },
    });
    if (table) {
      tableName = table.name;
      rowCount = table._count.rows;
    }
  }

  const runRows = await prisma.evaluationRun.findMany({
    where: { agentId: id, userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const runs: EvaluationRunSummary[] = runRows.map((r) => {
    const results = Array.isArray(r.results) ? (r.results as unknown as EvaluationResultRow[]) : [];
    return {
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      tableName: r.tableName,
      rows: results.length,
      succeeded: results.filter((x) => x.status === "success").length,
    };
  });
  const selectedRow = runRows.find((r) => r.id === run) ?? runRows[0] ?? null;
  const selected: EvaluationRunView | null = selectedRow
    ? {
        id: selectedRow.id,
        createdAt: selectedRow.createdAt.toISOString(),
        tableName: selectedRow.tableName,
        results: Array.isArray(selectedRow.results) ? (selectedRow.results as unknown as EvaluationResultRow[]) : [],
      }
    : null;

  return (
    <EvaluationsView
      agent={{ id: agent.id, name: agent.name }}
      setup={{
        hasTrigger: Boolean(trigger),
        tableName,
        rowCount,
        hasSetOutputs: evalOps.includes("setoutputs"),
        hasSetMetrics: evalOps.includes("setmetrics"),
      }}
      runs={runs}
      selected={selected}
    />
  );
}

export default function AgentEvaluationsPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <EvaluationsLoader {...props} />
    </Suspense>
  );
}
