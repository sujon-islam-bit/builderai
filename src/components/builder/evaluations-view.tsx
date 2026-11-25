"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, PlayIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { runEvaluation, type EvaluationResultRow } from "@/lib/actions/evaluations";
import { cn } from "@/lib/utils";

export interface EvaluationSetup {
  hasTrigger: boolean;
  tableName: string | null;
  rowCount: number;
  hasSetOutputs: boolean;
  hasSetMetrics: boolean;
}

export interface EvaluationRunSummary {
  id: string;
  createdAt: string;
  tableName: string;
  rows: number;
  succeeded: number;
}

export interface EvaluationRunView {
  id: string;
  createdAt: string;
  tableName: string;
  results: EvaluationResultRow[];
}

function StepRow({
  n,
  done,
  title,
  children,
}: {
  n: number;
  done: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          done ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <CheckIcon className="size-3.5" /> : n}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-0.5 text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

function ResultsTable({ run }: { run: EvaluationRunView }) {
  const inputCols = [...new Set(run.results.flatMap((r) => Object.keys(r.inputs)))];
  const outputCols = [...new Set(run.results.flatMap((r) => Object.keys(r.outputs)))];
  const metricCols = [...new Set(run.results.flatMap((r) => Object.keys(r.metrics)))];
  const averages = metricCols.map((name) => {
    const values = run.results.map((r) => r.metrics[name]).filter((v) => typeof v === "number");
    return { name, avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null };
  });
  const succeeded = run.results.filter((r) => r.status === "success").length;

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">Results</h2>
        <p className="text-sm text-muted-foreground">
          {new Date(run.createdAt).toLocaleString()} · dataset “{run.tableName || "Data table"}” · {succeeded} of{" "}
          {run.results.length} rows succeeded
        </p>
      </div>
      {averages.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {averages.map(
            (a) =>
              a.avg !== null && (
                <span key={a.name} className="rounded-full bg-muted px-3 py-1 text-[13px]">
                  {a.name}: <strong>{a.avg.toFixed(2)}</strong> average
                </span>
              ),
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Input</th>
              <th className="px-3 py-2 font-medium">Status</th>
              {inputCols.map((c) => (
                <th key={`i-${c}`} className="px-3 py-2 font-medium">{c}</th>
              ))}
              {outputCols.map((c) => (
                <th key={`o-${c}`} className="px-3 py-2 font-medium">{c}</th>
              ))}
              {metricCols.map((c) => (
                <th key={`m-${c}`} className="px-3 py-2 font-medium">{c}</th>
              ))}
              <th className="px-3 py-2 font-medium">Output</th>
            </tr>
          </thead>
          <tbody>
            {run.results.map((r, i) => (
              <tr key={i} className="border-b align-top last:border-0">
                <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                <td className="max-w-[220px] px-3 py-2">
                  <span className="line-clamp-3 whitespace-pre-wrap">{r.input || "—"}</span>
                </td>
                <td className="px-3 py-2">
                  {r.status === "success" ? (
                    <span className="text-emerald-600 dark:text-emerald-400">Success</span>
                  ) : r.status === "skipped" ? (
                    <span className="text-muted-foreground">Skipped</span>
                  ) : (
                    <span className="text-red-600 dark:text-red-400" title={r.error}>Failed</span>
                  )}
                </td>
                {inputCols.map((c) => (
                  <td key={`i-${c}`} className="max-w-[180px] px-3 py-2">
                    <span className="line-clamp-3 whitespace-pre-wrap">{r.inputs[c] ?? ""}</span>
                  </td>
                ))}
                {outputCols.map((c) => (
                  <td key={`o-${c}`} className="max-w-[180px] px-3 py-2">
                    <span className="line-clamp-3 whitespace-pre-wrap">{r.outputs[c] ?? ""}</span>
                  </td>
                ))}
                {metricCols.map((c) => (
                  <td key={`m-${c}`} className="px-3 py-2 font-medium">
                    {typeof r.metrics[c] === "number" ? r.metrics[c] : ""}
                  </td>
                ))}
                <td className="max-w-[260px] px-3 py-2 text-muted-foreground">
                  <span className="line-clamp-3 whitespace-pre-wrap">{r.error ?? r.output}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * The Evaluations tab (n8n-style, item 9): a plain-language setup checklist
 * whose state comes from the canvas itself, a Run button, and the results
 * of past evaluations — logged inputs/outputs and metric scores per row.
 */
export function EvaluationsView({
  agent,
  setup,
  runs,
  selected,
}: {
  agent: { id: string; name: string };
  setup: EvaluationSetup;
  runs: EvaluationRunSummary[];
  selected: EvaluationRunView | null;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canRun = setup.hasTrigger && setup.tableName !== null && setup.rowCount > 0;

  const onRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const result = await runEvaluation(agent.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/agents/${agent.id}/evaluations?run=${result.evaluationId}`);
      router.refresh();
    } catch {
      setError("The evaluation could not be started. Try again.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-6 md:px-8">
      <header className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{agent.name}</h1>
          <div className="flex items-center rounded-full bg-muted p-0.5" role="tablist" aria-label="Workflow views">
            <Link href={`/agents/${agent.id}`} className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground hover:text-foreground">
              Editor
            </Link>
            <Link href={`/executions?agent=${agent.id}`} className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground hover:text-foreground">
              Executions
            </Link>
            <span className="rounded-full bg-background px-3.5 py-1 text-[13px] font-medium shadow-sm">Evaluations</span>
          </div>
        </div>
        <div>
          <h2 className="text-lg font-semibold">Test your AI workflow over multiple inputs</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Evaluations measure performance against a test dataset: the workflow runs once for each row, and the
            scores show how good the answers are.
          </p>
        </div>
      </header>

      <section className="rounded-xl border p-4 md:p-5">
        <ol className="grid gap-5">
          <StepRow n={1} done={setup.hasTrigger && setup.tableName !== null} title="Wire up a test dataset">
            {setup.tableName ? (
              <p>
                Dataset: <strong className="text-foreground">{setup.tableName}</strong> ({setup.rowCount}{" "}
                {setup.rowCount === 1 ? "row" : "rows"}) — picked in the Evaluation Trigger block.
              </p>
            ) : (
              <p>
                Add an <strong className="text-foreground">Evaluation Trigger</strong> block in the{" "}
                <Link href={`/agents/${agent.id}`} className="font-medium text-primary underline underline-offset-2">editor</Link>{" "}
                and pick a data table — one input per row.
              </p>
            )}
          </StepRow>
          <StepRow n={2} done={setup.hasSetOutputs} title="Write workflow outputs back to dataset">
            <p>
              Add an <strong className="text-foreground">Evaluation</strong> block set to{" "}
              <strong className="text-foreground">Set Outputs</strong> to log each answer into the results below.
              {setup.hasSetOutputs ? " Done." : ""}
            </p>
          </StepRow>
          <StepRow n={3} done={setup.hasSetMetrics} title="Set up a quality score (optional)">
            <p>
              Add an <strong className="text-foreground">Evaluation</strong> block set to{" "}
              <strong className="text-foreground">Set Metrics</strong> to score each run — or skip this step and
              compare the outputs yourself.
            </p>
          </StepRow>
          <StepRow n={4} done={runs.length > 0} title="Run in editor">
            <div className="grid gap-2">
              <div>
                <Button onClick={onRun} disabled={!canRun || running}>
                  <PlayIcon className="size-4" />
                  {running ? "Running…" : "Run evaluation"}
                </Button>
              </div>
              <p className="text-[13px]">
                {canRun
                  ? `Runs the workflow ${setup.rowCount} ${setup.rowCount === 1 ? "time" : "times"}, once per row. Each run costs 1 credit — your own API key runs are free.`
                  : "Finish step 1 first — the button turns on when a dataset with rows is picked."}
              </p>
              {running && <p className="text-[13px]">Running row by row — this can take a while. Keep this tab open.</p>}
              {error && <p className="text-[13px] text-red-600 dark:text-red-400">{error}</p>}
            </div>
          </StepRow>
        </ol>
      </section>

      {selected && <ResultsTable run={selected} />}

      {runs.length > 1 && (
        <section className="grid gap-2">
          <h2 className="text-base font-semibold">Past evaluations</h2>
          <ul className="grid gap-1">
            {runs.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/agents/${agent.id}/evaluations?run=${r.id}`}
                  className={cn(
                    "flex flex-wrap gap-x-3 rounded-lg px-3 py-2 text-sm hover:bg-muted",
                    selected?.id === r.id && "bg-muted",
                  )}
                >
                  <span>{new Date(r.createdAt).toLocaleString()}</span>
                  <span className="text-muted-foreground">
                    {r.tableName || "Data table"} · {r.succeeded}/{r.rows} succeeded
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
