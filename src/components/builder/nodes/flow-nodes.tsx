"use client";

import { Handle, type NodeProps, Position, useUpdateNodeInternals } from "@xyflow/react";
import {
  AlignLeftIcon,
  ArchiveIcon,
  ArrowLeftRightIcon,
  FileDownIcon,
  FileUpIcon,
  ImageIcon,
  BotIcon,
  BrainIcon,
  CalendarClockIcon,
  CircleDashedIcon,
  ClipboardListIcon,
  CodeXmlIcon,
  DatabaseIcon,
  GitForkIcon,
  MailIcon,
  MergeIcon,
  OctagonXIcon,
  PlayIcon,
  RepeatIcon,
  ScanTextIcon,
  SigmaIcon,
  ArrowDownWideNarrowIcon,
  BracesIcon,
  CopyXIcon,
  FilterIcon,
  KeyRoundIcon,
  ListFilterIcon,
  ListTreeIcon,
  LockIcon,
  PilcrowIcon,
  SlidersHorizontalIcon,
  SplitIcon,
  SquareIcon,
  TagsIcon,
  TimerIcon,
  UserCheckIcon,
  WebhookIcon,
  WrenchIcon,
} from "lucide-react";
import { memo, useEffect } from "react";
import { getModelInfo } from "@/lib/agents/models";
import { HANDLES, type FromfileNodeData, type TofileNodeData } from "@/lib/agents/schema";
import { getToolCatalogEntry } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import type {
  AgentFlowNode,
  AggregateFlowNode,
  ApprovalFlowNode,
  ClassifierFlowNode,
  CompressionFlowNode,
  CryptoFlowNode,
  DedupeFlowNode,
  EditimageFlowNode,
  FromfileFlowNode,
  TofileFlowNode,
  ExtractorFlowNode,
  FilterFlowNode,
  HtmlFlowNode,
  LimitFlowNode,
  MarkdownFlowNode,
  RenamekeysFlowNode,
  SortFlowNode,
  SplitoutFlowNode,
  XmlFlowNode,
  FormFlowNode,
  GmailFlowNode,
  CodeFlowNode,
  DatetimeFlowNode,
  EndFlowNode,
  IfFlowNode,
  LoopFlowNode,
  MergeFlowNode,
  NoopFlowNode,
  RouterFlowNode,
  SetFlowNode,
  StartFlowNode,
  StopFlowNode,
  SummarizerFlowNode,
  SwitchFlowNode,
  ToolFlowNode,
  WaitFlowNode,
  WebhookFlowNode,
} from "../flow-types";
import { toolIcon } from "../tool-icons";
import { BaseNode, HandleLabel } from "./base-node";

/* ── Start ── */

export const StartNode = memo(function StartNode({ id, data, selected }: NodeProps<StartFlowNode>) {
  return (
    <BaseNode id={id} kind="start" icon={PlayIcon} title={data.label} subtitle="Start" selected={selected} variant="icon">
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

/* ── Agent ── */

export const AgentNode = memo(function AgentNode({ id, data, selected }: NodeProps<AgentFlowNode>) {
  const model = getModelInfo(data.model);
  return (
    <BaseNode id={id} kind="agent" icon={BotIcon} title={data.label} subtitle="Agent · LLM" selected={selected} className="w-64">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <div className="grid gap-2 border-t px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium">{model.label.replace("Claude ", "")}</span>
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">
            <BrainIcon className="size-3" /> {data.effort}
          </span>
          {data.memory && (
            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">
              <DatabaseIcon className="size-3" /> Memory
            </span>
          )}
        </div>
        <p className={cn("line-clamp-2 text-xs text-muted-foreground", !data.systemPrompt?.trim() && "italic")}>
          {data.systemPrompt?.trim() ? data.systemPrompt : "No system prompt"}
        </p>
      </div>
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
      <div className="flex justify-center pb-1">
        <HandleLabel className="flex items-center gap-1">
          <WrenchIcon className="size-2.5" /> tools
        </HandleLabel>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        id={HANDLES.tools}
        className="rounded-sm! border-amber-500/70!"
        title="Drag to a tool to attach it"
      />
    </BaseNode>
  );
});

/* ── Tool ── */

function toolSummary(data: ToolFlowNode["data"]) {
  if (data.toolId === "http_request") {
    const method = String(data.config.method ?? "GET");
    const url = String(data.config.url ?? "");
    try {
      return `${method} ${new URL(url.replace(/\{\{[^}]*\}\}/g, "x")).host}`;
    } catch {
      return method;
    }
  }
  if (data.toolId === "web_search") return data.config.provider === "tavily" ? "Tavily" : "Claude web search";
  if (data.toolId === "weather") return "Open-Meteo";
  return getToolCatalogEntry(data.toolId)?.summary;
}

export const ToolNode = memo(function ToolNode({ id, data, selected }: NodeProps<ToolFlowNode>) {
  const Icon = toolIcon(data.toolId);
  const summary = toolSummary(data);
  return (
    <BaseNode id={id} kind="tool" icon={Icon} title={data.label} subtitle="Tool" selected={selected} className="w-52">
      <Handle type="target" position={Position.Top} id={HANDLES.in} className="rounded-sm! border-amber-500/70!" />
      <div className="border-t px-3 py-2">
        <code className="block truncate font-mono text-[11px] text-foreground/80">{data.name}()</code>
        {summary && <p className="truncate text-[11px] text-muted-foreground">{summary}</p>}
      </div>
    </BaseNode>
  );
});

/* ── Router ── */

export const RouterNode = memo(function RouterNode({ id, data, selected }: NodeProps<RouterFlowNode>) {
  // Handles change when routes are added/removed; React Flow must re-measure them.
  const updateNodeInternals = useUpdateNodeInternals();
  const routeKey = data.routes.map((r) => r.id).join("|");
  useEffect(() => updateNodeInternals(id), [id, routeKey, updateNodeInternals]);

  const rows = [...data.routes.map((r) => ({ id: r.id, label: r.label })), { id: HANDLES.defaultRoute, label: "Default" }];

  return (
    <BaseNode
      id={id}
      kind="router"
      icon={GitForkIcon}
      title={data.label}
      subtitle={data.mode === "llm" ? "Router · LLM" : "Router · Keywords"}
      selected={selected}
      variant="icon"
    >
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles rows={rows} handleClassName="border-sky-500/70!" />
    </BaseNode>
  );
});

/* ── End ── */

export const EndNode = memo(function EndNode({ id, data, selected }: NodeProps<EndFlowNode>) {
  return (
    <BaseNode id={id} kind="end" icon={SquareIcon} title={data.label} subtitle="End" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
    </BaseNode>
  );
});

/* — Logic blocks (Batch 1) — */

/** Branch source handles stacked down the card's right edge (n8n-style);
    the branch names ride on the edges themselves. */
function StackedHandles({ rows, handleClassName }: { rows: { id: string; label: string; muted?: boolean }[]; handleClassName?: string }) {
  return (
    <>
      {rows.map((row, i) => (
        <Handle
          key={row.id}
          type="source"
          position={Position.Right}
          id={row.id}
          className={handleClassName}
          style={{ top: `${((i + 1) * 100) / (rows.length + 1)}%` }}
          title={row.label}
        />
      ))}
    </>
  );
}

export const IfNode = memo(function IfNode({ id, data, selected }: NodeProps<IfFlowNode>) {
  return (
    <BaseNode id={id} kind="if" icon={SplitIcon} title={data.label} subtitle="Condition" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          { id: HANDLES.trueBranch, label: "True" },
          { id: HANDLES.falseBranch, label: "False" },
        ]}
        handleClassName="border-violet-500/70!"
      />
    </BaseNode>
  );
});

export const SwitchNode = memo(function SwitchNode({ id, data, selected }: NodeProps<SwitchFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const caseKey = data.cases.map((c) => c.id).join("|");
  useEffect(() => updateNodeInternals(id), [id, caseKey, updateNodeInternals]);

  return (
    <BaseNode id={id} kind="switch" icon={ArrowLeftRightIcon} title={data.label} subtitle="Rules" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          ...data.cases.map((c) => ({ id: c.id, label: c.label })),
          { id: HANDLES.defaultRoute, label: "Default", muted: true },
        ]}
        handleClassName="border-indigo-500/70!"
      />
    </BaseNode>
  );
});

export const LoopNode = memo(function LoopNode({ id, data, selected }: NodeProps<LoopFlowNode>) {
  return (
    <BaseNode id={id} kind="loop" icon={RepeatIcon} title={data.label} subtitle="Each line" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          { id: HANDLES.loopBody, label: "Loop" },
          { id: HANDLES.loopDone, label: "Done", muted: true },
        ]}
        handleClassName="border-cyan-500/70!"
      />
    </BaseNode>
  );
});

const GMAIL_OP_LABELS: Record<string, string> = {
  send: "Send",
  get: "Get",
  getMany: "Get many",
  reply: "Reply",
  markAsRead: "Mark as read",
  markAsUnread: "Mark as unread",
  delete: "Delete",
  labelGetMany: "Labels",
  labelCreate: "Create label",
  draftCreate: "Create draft",
  threadGetMany: "Threads",
};

export const GmailNode = memo(function GmailNode({ id, data, selected }: NodeProps<GmailFlowNode>) {
  const sendOp = data.operation === "send" || data.operation === "reply";
  const subtitle = `${GMAIL_OP_LABELS[data.operation] ?? data.operation} · ${data.resource}`;
  return (
    <BaseNode id={id} kind="gmail" icon={MailIcon} title={data.label} subtitle={subtitle} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      {sendOp ? (
        <StackedHandles
          rows={[
            { id: HANDLES.approved, label: "Approved" },
            { id: HANDLES.rejected, label: "Rejected" },
          ]}
          handleClassName="border-red-500/70!"
        />
      ) : (
        <Handle type="source" position={Position.Right} id={HANDLES.out} />
      )}
    </BaseNode>
  );
});

/* ── Triggers (entry nodes: no input handle, like Start) ── */

export const WebhookNode = memo(function WebhookNode({ id, data, selected }: NodeProps<WebhookFlowNode>) {
  return (
    <BaseNode id={id} kind="webhook" icon={WebhookIcon} title={data.label} subtitle={data.method} selected={selected} variant="icon">
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const FormNode = memo(function FormNode({ id, data, selected }: NodeProps<FormFlowNode>) {
  const count = data.fieldsText.split("\n").map((l) => l.trim()).filter(Boolean).length;
  return (
    <BaseNode
      id={id}
      kind="form"
      icon={ClipboardListIcon}
      title={data.label}
      subtitle={count === 1 ? "1 field" : `${count} fields`}
      selected={selected}
      variant="icon"
    >
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const ApprovalNode = memo(function ApprovalNode({ id, data, selected }: NodeProps<ApprovalFlowNode>) {
  return (
    <BaseNode id={id} kind="approval" icon={UserCheckIcon} title={data.label} subtitle="Waits in Inbox" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          { id: HANDLES.approved, label: "Approved" },
          { id: HANDLES.rejected, label: "Rejected" },
        ]}
        handleClassName="border-amber-500/70!"
      />
    </BaseNode>
  );
});

/** One-line summary body for the simple pass-through logic blocks. */
function SimpleLogicNode({
  id,
  kind,
  icon,
  title,
  subtitle,
  summary,
  selected,
  width = "w-52",
  noOut = false,
}: {
  id: string;
  kind: "set" | "code" | "wait" | "datetime" | "merge" | "noop" | "stop";
  icon: typeof TimerIcon;
  title: string;
  subtitle: string;
  summary?: string;
  selected?: boolean;
  width?: string;
  noOut?: boolean;
}) {
  void summary;
  void width;
  const caption = subtitle.includes("·") ? subtitle.split("·")[1]?.trim() : subtitle;
  return (
    <BaseNode id={id} kind={kind} icon={icon} title={title} subtitle={caption} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      {!noOut && <Handle type="source" position={Position.Right} id={HANDLES.out} />}
    </BaseNode>
  );
}

export const SetNode = memo(function SetNode({ id, data, selected }: NodeProps<SetFlowNode>) {
  return (
    <SimpleLogicNode
      id={id}
      kind="set"
      icon={SlidersHorizontalIcon}
      title={data.label}
      subtitle="Set · Values"
      summary={data.fields.map((f) => f.name).join(", ") || "No values"}
      selected={selected}
    />
  );
});

export const CodeNode = memo(function CodeNode({ id, data, selected }: NodeProps<CodeFlowNode>) {
  const firstLine = data.code.split("\n").find((l) => l.trim() && !l.trim().startsWith("//"))?.trim();
  return (
    <SimpleLogicNode
      id={id}
      kind="code"
      icon={CodeXmlIcon}
      title={data.label}
      subtitle="Code · JavaScript"
      summary={firstLine ?? "JavaScript"}
      selected={selected}
    />
  );
});

export const WaitNode = memo(function WaitNode({ id, data, selected }: NodeProps<WaitFlowNode>) {
  return (
    <SimpleLogicNode
      id={id}
      kind="wait"
      icon={TimerIcon}
      title={data.label}
      subtitle="Wait · Pause"
      summary={`Pause for ${data.seconds} second${data.seconds === 1 ? "" : "s"}`}
      selected={selected}
      width="w-48"
    />
  );
});

const DATETIME_SUMMARY: Record<DatetimeFlowNode["data"]["operation"], string> = {
  now: "Current date & time",
  format: "Reformat the date in the text",
  add: "Add time to the date",
  subtract: "Subtract time from the date",
};

export const DatetimeNode = memo(function DatetimeNode({ id, data, selected }: NodeProps<DatetimeFlowNode>) {
  return (
    <SimpleLogicNode
      id={id}
      kind="datetime"
      icon={CalendarClockIcon}
      title={data.label}
      subtitle="Date & Time"
      summary={DATETIME_SUMMARY[data.operation]}
      selected={selected}
    />
  );
});

export const MergeNode = memo(function MergeNode({ id, data, selected }: NodeProps<MergeFlowNode>) {
  return <SimpleLogicNode id={id} kind="merge" icon={MergeIcon} title={data.label} subtitle="Merge · Join paths" selected={selected} width="w-44" />;
});

export const NoopNode = memo(function NoopNode({ id, data, selected }: NodeProps<NoopFlowNode>) {
  return (
    <SimpleLogicNode id={id} kind="noop" icon={CircleDashedIcon} title={data.label} subtitle="No operation" selected={selected} width="w-44" />
  );
});

export const StopNode = memo(function StopNode({ id, data, selected }: NodeProps<StopFlowNode>) {
  return (
    <SimpleLogicNode
      id={id}
      kind="stop"
      icon={OctagonXIcon}
      title={data.label}
      subtitle={data.failRun ? "Stop · As error" : "Stop · Ends run"}
      summary={data.message || "Ends the run here"}
      selected={selected}
      width="w-48"
      noOut
    />
  );
});


/* — AI utility blocks + data Summarize (item 2) — */

export const ClassifierNode = memo(function ClassifierNode({ id, data, selected }: NodeProps<ClassifierFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const catKey = data.categories.map((c) => c.id).join("|") + (data.whenNoMatch === "other" ? "|other" : "");
  useEffect(() => updateNodeInternals(id), [id, catKey, updateNodeInternals]);

  return (
    <BaseNode id={id} kind="classifier" icon={TagsIcon} title={data.label} subtitle="Classify" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          ...data.categories.map((c) => ({ id: c.id, label: c.label })),
          ...(data.whenNoMatch === "other" ? [{ id: HANDLES.other, label: "Other", muted: true }] : []),
        ]}
        handleClassName="border-purple-500/70!"
      />
    </BaseNode>
  );
});

export const ExtractorNode = memo(function ExtractorNode({ id, data, selected }: NodeProps<ExtractorFlowNode>) {
  return (
    <BaseNode id={id} kind="extractor" icon={ScanTextIcon} title={data.label} subtitle="Extract" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const SummarizerNode = memo(function SummarizerNode({ id, data, selected }: NodeProps<SummarizerFlowNode>) {
  return (
    <BaseNode id={id} kind="summarizer" icon={AlignLeftIcon} title={data.label} subtitle="Summarize" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const AggregateNode = memo(function AggregateNode({ id, data, selected }: NodeProps<AggregateFlowNode>) {
  return (
    <BaseNode id={id} kind="aggregate" icon={SigmaIcon} title={data.label} subtitle="Summarize" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

/* — Data transformation batch (item 3) — */

export const FilterNode = memo(function FilterNode({ id, data, selected }: NodeProps<FilterFlowNode>) {
  return (
    <BaseNode id={id} kind="filter" icon={ListFilterIcon} title={data.label} subtitle="Conditions" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <StackedHandles
        rows={[
          { id: HANDLES.kept, label: "Kept" },
          { id: HANDLES.discarded, label: "Discarded", muted: true },
        ]}
        handleClassName="border-sky-500/70!"
      />
    </BaseNode>
  );
});

export const LimitNode = memo(function LimitNode({ id, data, selected }: NodeProps<LimitFlowNode>) {
  return (
    <BaseNode id={id} kind="limit" icon={ListTreeIcon} title={data.label} subtitle={`Max ${data.maxItems}`} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const DedupeNode = memo(function DedupeNode({ id, data, selected }: NodeProps<DedupeFlowNode>) {
  return (
    <BaseNode id={id} kind="dedupe" icon={CopyXIcon} title={data.label} subtitle="Remove duplicates" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const SplitoutNode = memo(function SplitoutNode({ id, data, selected }: NodeProps<SplitoutFlowNode>) {
  return (
    <BaseNode id={id} kind="splitout" icon={SplitIcon} title={data.label} subtitle={data.field || "Split out"} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const SortNode = memo(function SortNode({ id, data, selected }: NodeProps<SortFlowNode>) {
  return (
    <BaseNode id={id} kind="sort" icon={ArrowDownWideNarrowIcon} title={data.label} subtitle={data.mode === "simple" ? "Sort by field" : data.mode} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const RenamekeysNode = memo(function RenamekeysNode({ id, data, selected }: NodeProps<RenamekeysFlowNode>) {
  return (
    <BaseNode id={id} kind="renamekeys" icon={KeyRoundIcon} title={data.label} subtitle="Rename keys" selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const HtmlNode = memo(function HtmlNode({ id, data, selected }: NodeProps<HtmlFlowNode>) {
  return (
    <BaseNode id={id} kind="html" icon={CodeXmlIcon} title={data.label} subtitle={data.operation} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const MarkdownNode = memo(function MarkdownNode({ id, data, selected }: NodeProps<MarkdownFlowNode>) {
  return (
    <BaseNode id={id} kind="markdown" icon={PilcrowIcon} title={data.label} subtitle={data.mode === "markdownToHtml" ? "Markdown to HTML" : "HTML to Markdown"} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const XmlNode = memo(function XmlNode({ id, data, selected }: NodeProps<XmlFlowNode>) {
  return (
    <BaseNode id={id} kind="xml" icon={BracesIcon} title={data.label} subtitle={data.mode === "xmlToJson" ? "XML to JSON" : "JSON to XML"} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const CryptoNode = memo(function CryptoNode({ id, data, selected }: NodeProps<CryptoFlowNode>) {
  return (
    <BaseNode id={id} kind="crypto" icon={LockIcon} title={data.label} subtitle={data.action} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

const TOFILE_SUBTITLES: Record<TofileNodeData["operation"], string> = {
  csv: "To CSV file", json: "To JSON file", text: "To text file", html: "To HTML file", ics: "To calendar file", base64: "Base64 to file",
};
const FROMFILE_SUBTITLES: Record<FromfileNodeData["operation"], string> = {
  csv: "From CSV file", json: "From JSON file", text: "Read text file", xml: "From XML file", html: "From HTML table", base64: "File to base64",
};

export const TofileNode = memo(function TofileNode({ id, data, selected }: NodeProps<TofileFlowNode>) {
  return (
    <BaseNode id={id} kind="tofile" icon={FileDownIcon} title={data.label} subtitle={TOFILE_SUBTITLES[data.operation]} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const FromfileNode = memo(function FromfileNode({ id, data, selected }: NodeProps<FromfileFlowNode>) {
  return (
    <BaseNode id={id} kind="fromfile" icon={FileUpIcon} title={data.label} subtitle={FROMFILE_SUBTITLES[data.operation]} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const CompressionNode = memo(function CompressionNode({ id, data, selected }: NodeProps<CompressionFlowNode>) {
  return (
    <BaseNode id={id} kind="compression" icon={ArchiveIcon} title={data.label} subtitle={data.operation === "compress" ? `Compress (${data.format})` : "Decompress"} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});

export const EditimageNode = memo(function EditimageNode({ id, data, selected }: NodeProps<EditimageFlowNode>) {
  return (
    <BaseNode id={id} kind="editimage" icon={ImageIcon} title={data.label} subtitle={data.operation} selected={selected} variant="icon">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <Handle type="source" position={Position.Right} id={HANDLES.out} />
    </BaseNode>
  );
});


export const nodeTypes = {
  start: StartNode,
  agent: AgentNode,
  tool: ToolNode,
  router: RouterNode,
  end: EndNode,
  if: IfNode,
  switch: SwitchNode,
  set: SetNode,
  code: CodeNode,
  wait: WaitNode,
  loop: LoopNode,
  datetime: DatetimeNode,
  merge: MergeNode,
  noop: NoopNode,
  stop: StopNode,
  approval: ApprovalNode,
  gmail: GmailNode,
  webhook: WebhookNode,
  form: FormNode,
  classifier: ClassifierNode,
  extractor: ExtractorNode,
  summarizer: SummarizerNode,
  aggregate: AggregateNode,
  filter: FilterNode,
  limit: LimitNode,
  dedupe: DedupeNode,
  splitout: SplitoutNode,
  sort: SortNode,
  renamekeys: RenamekeysNode,
  html: HtmlNode,
  markdown: MarkdownNode,
  xml: XmlNode,
  crypto: CryptoNode,
  tofile: TofileNode,
  fromfile: FromfileNode,
  compression: CompressionNode,
  editimage: EditimageNode,
};
