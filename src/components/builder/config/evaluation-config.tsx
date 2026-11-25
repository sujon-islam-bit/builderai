"use client";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { EvaluationNodeData } from "@/lib/agents/schema";
import { DEFAULT_JUDGE_PROMPT } from "@/lib/evaluation-shared";
import { Field, Section } from "./fields";

function PlainNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">{children}</p>;
}

const OPERATIONS = [
  { value: "setinputs", label: "Set Inputs", hint: "Log extra columns (like the question asked) into the results table." },
  { value: "setoutputs", label: "Set Outputs", hint: "Log the workflow's outputs into the results table." },
  { value: "setmetrics", label: "Set Metrics", hint: "Score the run's quality — the score shows in the Evaluations tab." },
  { value: "checkevaluating", label: "Check If Evaluating", hint: "Send evaluation runs down one path and normal runs down the other." },
] as const;

const METRICS = [
  { value: "correctness", label: "Correctness (AI-based)", hint: "An AI judge checks the answer against the reference. Score 1 (worst) to 5 (best)." },
  { value: "helpfulness", label: "Helpfulness (AI-based)", hint: "An AI judge checks whether the answer actually addresses the question. Score 1 to 5." },
  { value: "similarity", label: "String Similarity", hint: "How close the answer is to the reference, character by character. Score 0 to 1." },
  { value: "categorization", label: "Categorization", hint: "1 when the answer matches the reference exactly, 0 when it does not." },
  { value: "toolsused", label: "Tools Used", hint: "1 when the run used a tool (search, calculator…), 0 when it did not." },
  { value: "custom", label: "Custom Metrics", hint: "Your own numbers, worked out earlier in the workflow and mapped here." },
] as const;

/**
 * Settings for the Evaluation block: one block, four operations (mirrors
 * n8n's Evaluation node). Scores and logged values appear in the editor's
 * Evaluations tab — they are never written back to the dataset table.
 */
export function EvaluationConfig({
  data,
  onChange,
}: {
  data: EvaluationNodeData;
  onChange: (patch: Partial<EvaluationNodeData>) => void;
}) {
  const op = OPERATIONS.find((o) => o.value === data.operation) ?? OPERATIONS[1];
  const metric = METRICS.find((m) => m.value === data.metric) ?? METRICS[0];
  const isAiMetric = data.metric === "correctness" || data.metric === "helpfulness";

  return (
    <div className="grid gap-6">
      <Section title="Evaluation">
        <Field label="Name">
          {(id) => (
            <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />
          )}
        </Field>
        <Field label="Operation" hint={op.hint}>
          {(id) => (
            <Select value={data.operation} onValueChange={(v) => onChange({ operation: v as EvaluationNodeData["operation"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPERATIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </Section>

      {(data.operation === "setinputs" || data.operation === "setoutputs") && (
        <Section title={data.operation === "setinputs" ? "Inputs" : "Outputs"}>
          <PlainNote>
            One per line, as <code>name = value</code>. Values can use {"{{input}}"} and other
            templates. These show in the Evaluations tab — they are not written to the data table.
          </PlainNote>
          <Field label={data.operation === "setinputs" ? "Inputs" : "Outputs"}>
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                value={data.valuesText}
                placeholder={data.operation === "setinputs" ? "question = {{input}}" : "answer = {{text}}"}
                onChange={(e) => onChange({ valuesText: e.target.value })}
              />
            )}
          </Field>
        </Section>
      )}

      {data.operation === "setmetrics" && (
        <Section title="Metric">
          <PlainNote>Metrics measure the quality of a run. They will be displayed in the Evaluations tab.</PlainNote>
          <Field label="Metric" hint={metric.hint}>
            {(id) => (
              <Select value={data.metric} onValueChange={(v) => onChange({ metric: v as EvaluationNodeData["metric"] })}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METRICS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>

          {data.metric === "custom" ? (
            <Field label="Metrics to return" hint="One per line, as name = value. Values must come out as numbers.">
              {(id) => (
                <Textarea
                  id={id}
                  rows={4}
                  value={data.customMetricsText}
                  placeholder={"word_count = {{input}}"}
                  onChange={(e) => onChange({ customMetricsText: e.target.value })}
                />
              )}
            </Field>
          ) : (
            <>
              {data.metric !== "toolsused" && (
                <>
                  <Field label="Expected answer" hint="The reference the run is scored against. Templates work here.">
                    {(id) => (
                      <Textarea
                        id={id}
                        rows={2}
                        value={data.expectedAnswer}
                        placeholder="The correct answer"
                        onChange={(e) => onChange({ expectedAnswer: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field label="Actual answer" hint="What the workflow produced.">
                    {(id) => (
                      <Textarea
                        id={id}
                        rows={2}
                        value={data.actualAnswer}
                        onChange={(e) => onChange({ actualAnswer: e.target.value })}
                      />
                    )}
                  </Field>
                </>
              )}
              {isAiMetric && (
                <Field label="Judge prompt" hint="Sent to the model with {expected_answer} and {actual_answer} filled in. Leave empty for the standard prompt.">
                  {(id) => (
                    <Textarea
                      id={id}
                      rows={5}
                      value={data.prompt}
                      placeholder={DEFAULT_JUDGE_PROMPT}
                      onChange={(e) => onChange({ prompt: e.target.value })}
                    />
                  )}
                </Field>
              )}
              <Field label="Metric name" hint="The column name in the results table. Empty = the metric's own name.">
                {(id) => (
                  <Input
                    id={id}
                    value={data.metricName}
                    maxLength={80}
                    placeholder={metric.label.replace(/ \(.*\)$/, "")}
                    onChange={(e) => onChange({ metricName: e.target.value })}
                  />
                )}
              </Field>
            </>
          )}
        </Section>
      )}

      {data.operation === "checkevaluating" && (
        <PlainNote>
          Runs that started from an evaluation go down the <strong>Evaluation</strong> path;
          ordinary runs go down <strong>Normal</strong>. Wire both paths on the canvas.
        </PlainNote>
      )}
    </div>
  );
}
