import type { AgentGraph } from "./schema";

/**
 * A small, server-safe summary of a template's graph for the Templates
 * library cards and detail page: the blocks it uses, in canvas order.
 */

const KIND_LABELS: Record<string, string> = {
  agent: "AI Agent",
  tool: "Tool",
  router: "Router",
  classifier: "Text Classifier",
  extractor: "Information Extractor",
  summarizer: "Summarize Text",
  aggregate: "Summarize",
  if: "If",
  switch: "Switch",
  set: "Set",
  code: "Code",
  wait: "Wait",
  loop: "Loop",
  datetime: "Date & Time",
  merge: "Merge",
  noop: "No Operation",
  stop: "Stop and Error",
  approval: "Human Approval",
  gmail: "Gmail",
  googlesheets: "Google Sheets",
  webhook: "Webhook",
  form: "Form",
  filter: "Filter",
  limit: "Limit",
  dedupe: "Remove Duplicates",
  splitout: "Split Out",
  sort: "Sort",
  renamekeys: "Rename Keys",
  html: "HTML",
  markdown: "Markdown",
  xml: "XML",
  crypto: "Crypto",
  tofile: "Convert to File",
  fromfile: "Extract from File",
  compression: "Compression",
  editimage: "Edit Image",
  datatable: "Data Table",
  evaluationtrigger: "Evaluation Trigger",
  evaluation: "Evaluation",
};

export interface TemplateStep {
  kind: string;
  kindLabel: string;
  label: string;
}

export interface TemplateSummary {
  steps: TemplateStep[];
  blockCount: number;
}

export function summarizeGraph(graph: AgentGraph): TemplateSummary {
  const steps = graph.nodes
    .filter((n) => n.type !== "start" && n.type !== "end")
    .map((n) => ({
      kind: n.type,
      kindLabel: KIND_LABELS[n.type] ?? n.type,
      label: (n.data as { label?: string }).label ?? KIND_LABELS[n.type] ?? n.type,
    }));
  return { steps, blockCount: graph.nodes.length };
}
