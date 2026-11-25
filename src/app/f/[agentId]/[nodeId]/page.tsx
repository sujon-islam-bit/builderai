import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import { runPublicTrigger } from "@/lib/triggers/public-run";

export const metadata: Metadata = { title: "Form" };

/** Field labels from the node's fields text: one per line, * = required. */
function parseFields(fieldsText: string): { label: string; required: boolean }[] {
  return fieldsText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) =>
      line.endsWith("*") ? { label: line.slice(0, -1).trim(), required: true } : { label: line, required: false },
    )
    .filter((f) => f.label !== "");
}

async function loadForm(agentId: string, nodeId: string) {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: { id: true, name: true, graph: true, published: true, disabled: true, archived: true },
  });
  if (!agent || agent.archived) return null;
  const graph = parseAgentGraph(agent.graph);
  const node = graph?.nodes.find((n) => n.id === nodeId);
  if (!node || node.type !== "form") return null;
  return { agent, node };
}

export default function PublicFormPage(props: {
  params: Promise<{ agentId: string; nodeId: string }>;
  searchParams: Promise<{ run?: string; error?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-6 text-center">
          <p className="text-sm text-muted-foreground">Loading the form…</p>
        </main>
      }
    >
      <FormContent {...props} />
    </Suspense>
  );
}

async function FormContent({
  params,
  searchParams,
}: {
  params: Promise<{ agentId: string; nodeId: string }>;
  searchParams: Promise<{ run?: string; error?: string }>;
}) {
  await connection();
  const { agentId, nodeId } = await params;
  const { run: runId, error } = await searchParams;
  const loaded = await loadForm(agentId, nodeId);

  if (!loaded) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">This form could not be found</h1>
        <p className="mt-2 text-sm text-muted-foreground">The link may be wrong, or the workflow was removed.</p>
      </main>
    );
  }
  const { agent, node } = loaded;

  if (!agent.published || agent.disabled) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">This form is not open</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {agent.disabled ? "The workflow behind it has been disabled." : "The workflow behind it is not published yet."}
        </p>
      </main>
    );
  }

  const fields = parseFields(node.data.fieldsText);
  const title = node.data.title.trim() || agent.name;

  const finishedRun = runId
    ? await prisma.run.findFirst({
        where: { id: runId, agentId: agent.id },
        select: { status: true, output: true },
      })
    : null;

  async function submit(formData: FormData) {
    "use server";
    const fresh = await loadForm(agentId, nodeId);
    if (!fresh) redirect(`/f/${agentId}/${nodeId}`);
    const freshFields = parseFields(fresh.node.data.fieldsText);
    const lines: string[] = [];
    for (const [index, field] of freshFields.entries()) {
      const value = String(formData.get(`field-${index}`) ?? "").trim();
      if (field.required && !value) {
        redirect(`/f/${agentId}/${nodeId}?error=${encodeURIComponent(`"${field.label}" is required.`)}`);
      }
      lines.push(`${field.label}: ${value}`);
    }
    const run = await runPublicTrigger({ agentId, nodeId, kind: "form", input: lines.join("\n") });
    if (!run.ok) {
      redirect(`/f/${agentId}/${nodeId}?error=${encodeURIComponent(run.error)}`);
    }
    redirect(`/f/${agentId}/${nodeId}?run=${run.result.runId}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Fill this in and the workflow runs right away.</p>

      {finishedRun ? (
        <div className="mt-8 rounded-2xl border bg-card p-5">
          <p className="text-sm font-medium text-emerald-600">✓ Submitted — the workflow ran.</p>
          {finishedRun.status === "waiting" ? (
            <p className="mt-2 text-sm text-muted-foreground">It is now waiting for the owner&apos;s approval.</p>
          ) : finishedRun.output ? (
            <pre className="mt-3 whitespace-pre-wrap text-sm">{finishedRun.output}</pre>
          ) : null}
          <a href={`/f/${agentId}/${nodeId}`} className="mt-4 inline-block text-sm font-medium text-brand underline">
            Send another
          </a>
        </div>
      ) : (
        <form action={submit} className="mt-8 grid gap-4">
          {error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          ) : null}
          {fields.map((field, index) => (
            <label key={index} className="grid gap-1.5 text-sm font-medium">
              <span>
                {field.label}
                {field.required ? <span className="text-red-500"> *</span> : null}
              </span>
              <input
                name={`field-${index}`}
                required={field.required}
                className="h-11 rounded-xl border bg-background px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-brand/40"
              />
            </label>
          ))}
          <button
            type="submit"
            className="mt-2 h-11 rounded-xl bg-brand text-sm font-semibold text-white hover:opacity-90"
          >
            Submit
          </button>
        </form>
      )}
    </main>
  );
}
