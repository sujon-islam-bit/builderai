"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { getAgentForUser } from "@/lib/agents/data";
import { getAgentKnowledgeText } from "@/lib/agents/knowledge";
import { parseAgentGraph, type EvaluationtriggerNodeData } from "@/lib/agents/schema";
import { getAdminSettings } from "@/lib/admin/settings";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { createRunRecorder } from "@/lib/runs/steps";
import { getAiClient } from "@/lib/runtime/provider";
import { runAgentGraph } from "@/lib/runtime/run";
import { requireUser } from "@/lib/session";

const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_ROWS = 200;

export interface EvaluationResultRow {
  input: string;
  runId: string | null;
  status: "success" | "error" | "skipped";
  error?: string;
  output: string;
  inputs: Record<string, string>;
  outputs: Record<string, string>;
  metrics: Record<string, number>;
}

export type RunEvaluationResult =
  | { ok: true; evaluationId: string; rows: number; scored: number }
  | { ok: false; error: string };

/** The text one dataset row feeds into the workflow: an "input" column wins,
 * a single-column table uses that cell, anything else becomes name: value lines. */
function rowInput(columns: string[], data: Record<string, unknown>): string {
  const cell = (name: string) => {
    const v = data[name];
    if (v === null || v === undefined) return "";
    return typeof v === "string" ? v : JSON.stringify(v);
  };
  const inputCol = columns.find((c) => c.toLowerCase() === "input");
  if (inputCol) return cell(inputCol).trim();
  if (columns.length === 1) return cell(columns[0]).trim();
  return columns
    .map((c) => ({ c, v: cell(c).trim() }))
    .filter(({ v }) => v !== "")
    .map(({ c, v }) => `${c}: ${v}`)
    .join("\n")
    .trim();
}

/** Ask the run's model to score one AI-judged metric; null when unparseable. */
async function judgeScore(
  client: Awaited<ReturnType<typeof getAiClient>>,
  model: string,
  job: { expected: string; actual: string; prompt: string },
  signal: AbortSignal,
): Promise<number | null> {
  const prompt = job.prompt
    .replaceAll("{expected_answer}", job.expected)
    .replaceAll("{actual_answer}", job.actual);
  try {
    const response = await client.beta.messages.create(
      { model, max_tokens: 512, messages: [{ role: "user", content: prompt }] },
      { signal },
    );
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => ("text" in b ? b.text : ""))
      .join("");
    const json = text.match(/\{[^{}]*"score"\s*:\s*([0-9.]+)[^{}]*\}/);
    const raw = json ? Number(json[1]) : Number(text.match(/[1-5](?:\.[0-9])?/)?.[0]);
    if (!Number.isFinite(raw)) return null;
    return Math.max(1, Math.min(5, Math.round(raw * 10) / 10));
  } catch {
    return null;
  }
}

/**
 * Run an evaluation (n8n-style, item 9): the workflow runs once per row of
 * the Evaluation Trigger's data table, each run with the evaluation
 * collector active. Every row is a normal run — recorded in Executions with
 * trigger "evaluation" and charged 1 credit like any other run (BYOK runs
 * are free; failed runs are refunded). AI-judged metrics are scored here,
 * after each row's run, with the workspace model. The whole result set is
 * saved as one EvaluationRun for the Evaluations tab.
 */
export async function runEvaluation(agentId: string): Promise<RunEvaluationResult> {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent) return { ok: false, error: "Workflow not found." };
  if (agent.disabled) return { ok: false, error: "This workflow has been disabled by the workspace owner." };

  const userRow = await prisma.user.findUnique({
    where: { id: user.id },
    select: { suspended: true },
  });
  if (userRow?.suspended) return { ok: false, error: "This account is suspended. Contact the workspace owner." };

  const graph = parseAgentGraph(agent.graph);
  if (!graph) return { ok: false, error: "This workflow's saved canvas is invalid. Open it in the builder and save again." };

  const trigger = graph.nodes.find((n) => n.type === "evaluationtrigger");
  if (!trigger) {
    return { ok: false, error: "Add an Evaluation Trigger block first — it picks the test dataset." };
  }
  const triggerData = trigger.data as EvaluationtriggerNodeData;
  if (!triggerData.tableId) {
    return { ok: false, error: "Pick a data table in the Evaluation Trigger block first." };
  }
  const table = await prisma.dataTable.findFirst({
    where: { id: triggerData.tableId, userId: user.id },
    include: { rows: { orderBy: { createdAt: "asc" }, take: MAX_ROWS } },
  });
  if (!table) return { ok: false, error: "That data table no longer exists. Pick another one in the Evaluation Trigger." };
  if (table.rows.length === 0) return { ok: false, error: "The test dataset is empty — add at least one row to the table." };

  const columns = (Array.isArray(table.columns) ? table.columns : [])
    .map((c) => (c && typeof c === "object" && "name" in c ? String((c as { name: unknown }).name) : ""))
    .filter(Boolean);
  const limit = triggerData.limitRows ? Math.max(1, Math.min(MAX_ROWS, triggerData.maxRows)) : MAX_ROWS;
  const dataset = table.rows.slice(0, limit);

  const adminSettings = await getAdminSettings();
  const byokClient = await getByokClient(user.id);
  // The judge client is created lazily — only AI-judged metrics need it, and
  // a missing key must not block deterministic metrics.
  let judgeClient: Awaited<ReturnType<typeof getAiClient>> | null = null;
  const knowledgeText = agent.kind === "agent" ? await getAgentKnowledgeText(agent.id) : "";

  const results: EvaluationResultRow[] = [];
  let outOfCredits = false;

  for (const row of dataset) {
    const input = rowInput(columns, (row.data ?? {}) as Record<string, unknown>);
    if (!input) {
      results.push({ input: "", runId: null, status: "skipped", error: "Empty row — nothing to run.", output: "", inputs: {}, outputs: {}, metrics: {} });
      continue;
    }
    if (outOfCredits) {
      results.push({ input, runId: null, status: "error", error: "Out of credits — this row was not run.", output: "", inputs: {}, outputs: {}, metrics: {} });
      continue;
    }

    let credit: CreditReservation | null = null;
    if (!byokClient) {
      const reserved = await reserveCredit(user.id);
      if (!reserved.ok) {
        outOfCredits = true;
        results.push({ input, runId: null, status: "error", error: "Out of credits — this row was not run.", output: "", inputs: {}, outputs: {}, metrics: {} });
        continue;
      }
      credit = reserved.reservation;
    }

    const runRow = await prisma.run.create({
      data: {
        userId: user.id,
        agentId: agent.id,
        agentName: agent.name,
        conversationId: null,
        trigger: "evaluation",
        status: "running",
        input,
        steps: [],
      },
      select: { id: true },
    });
    const runId = runRow.id;
    const startedAtMs = Date.now();
    const recorder = createRunRecorder(startedAtMs);
    let streamedText = "";
    let settled = false;

    try {
      const run = runAgentGraph({
        graph,
        input,
        conversationId: `evaluation:${runId}`,
        history: [],
        signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
        timeoutMs: RUN_TIMEOUT_MS,
        userId: user.id,
        projectId: agent.projectId,
        entryNodeId: trigger.id,
        evaluation: true,
        ...(knowledgeText ? { knowledgeText } : {}),
        ...(byokClient ? { anthropic: byokClient } : {}),
      });
      let step = await run.next();
      while (!step.done) {
        if (step.value.type === "text") streamedText += step.value.text;
        recorder.add(step.value);
        step = await run.next();
      }
      const result = step.value;

      if (result.waiting) {
        if (credit) await refundCredit(credit);
        settled = true;
        const summary = recorder.finish();
        await prisma.run.update({
          where: { id: runId },
          data: {
            status: "error",
            output: streamedText,
            error: "The workflow paused for approval — an evaluation cannot wait for an approval.",
            steps: summary.steps as unknown as Prisma.InputJsonValue,
            inputTokens: summary.inputTokens,
            outputTokens: summary.outputTokens,
            finishedAt: new Date(),
            durationMs: Date.now() - startedAtMs,
            creditsUsed: 0,
          },
        });
        results.push({
          input, runId, status: "error",
          error: "The workflow paused for approval — an evaluation cannot wait for an approval.",
          output: streamedText, inputs: {}, outputs: {}, metrics: {},
        });
        continue;
      }

      const collector = result.evaluation;
      const metrics: Record<string, number> = { ...(collector?.metrics ?? {}) };
      if (collector?.aiMetric) {
        judgeClient ??= byokClient ?? (await getAiClient().catch(() => null));
        const score = judgeClient
          ? await judgeScore(judgeClient, adminSettings.model, collector.aiMetric, AbortSignal.timeout(60_000))
          : null;
        if (score !== null) metrics[collector.aiMetric.name] = score;
      }

      const charged = result.ok || streamedText.trim() !== "";
      if (credit) {
        await (charged ? chargeCredit(credit, runId) : refundCredit(credit));
        settled = true;
      }
      const summary = recorder.finish();
      await prisma.run.update({
        where: { id: runId },
        data: {
          status: result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error",
          output: result.output,
          error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
          steps: summary.steps as unknown as Prisma.InputJsonValue,
          inputTokens: summary.inputTokens,
          outputTokens: summary.outputTokens,
          finishedAt: new Date(),
          durationMs: Date.now() - startedAtMs,
          creditsUsed: credit && charged ? 1 : 0,
        },
      });
      results.push({
        input,
        runId,
        status: result.ok ? "success" : "error",
        ...(result.ok ? {} : { error: summary.error ?? "The run failed." }),
        output: result.output,
        inputs: collector?.inputs ?? {},
        outputs: collector?.outputs ?? {},
        metrics,
      });
    } catch (error) {
      if (credit && !settled) await refundCredit(credit).catch(() => undefined);
      const message = error instanceof Error ? error.message : "The run failed.";
      const summary = recorder.finish();
      await prisma.run
        .update({
          where: { id: runId },
          data: {
            status: "error",
            error: message,
            steps: summary.steps as unknown as Prisma.InputJsonValue,
            inputTokens: summary.inputTokens,
            outputTokens: summary.outputTokens,
            finishedAt: new Date(),
            durationMs: Date.now() - startedAtMs,
            creditsUsed: 0,
          },
        })
        .catch(() => undefined);
      results.push({ input, runId, status: "error", error: message, output: streamedText, inputs: {}, outputs: {}, metrics: {} });
    }
  }

  const saved = await prisma.evaluationRun.create({
    data: {
      agentId: agent.id,
      userId: user.id,
      tableId: table.id,
      tableName: table.name,
      results: results as unknown as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
  revalidatePath(`/agents/${agent.id}/evaluations`);
  const scored = results.filter((r) => Object.keys(r.metrics).length > 0).length;
  return { ok: true, evaluationId: saved.id, rows: results.length, scored };
}
