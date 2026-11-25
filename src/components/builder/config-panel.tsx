"use client";

import { Trash2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GraphSettings } from "@/lib/agents/schema";
import { HANDLES } from "@/lib/agents/schema";
import type { GraphIssue } from "@/lib/agents/validate";
import { AgentConfig } from "./config/agent-config";
import { AggregateConfig, ClassifierConfig, ExtractorConfig, SummarizerConfig } from "./config/ai-configs";
import {
  CompressionConfig,
  CryptoConfig,
  DedupeConfig,
  EditimageConfig,
  FilterConfig,
  FromfileConfig,
  HtmlConfig,
  LimitConfig,
  MarkdownConfig,
  RenamekeysConfig,
  SortConfig,
  SplitoutConfig,
  TofileConfig,
  XmlConfig,
} from "./config/data-configs";
import { FormConfig } from "./config/form-config";
import { DatatableConfig } from "./config/datatable-config";
import { EvaluationConfig } from "./config/evaluation-config";
import { EvaluationtriggerConfig } from "./config/evaluationtrigger-config";
import { GmailConfig } from "./config/gmail-config";
import { GoogleSheetsConfig } from "./config/googlesheets-config";
import { WebhookConfig } from "./config/webhook-config";
import { GraphSettingsPanel } from "./config/graph-settings";
import {
  CodeConfig,
  DatetimeConfig,
  IfConfig,
  LoopConfig,
  MergeConfig,
  NoopConfig,
  SetConfig,
  ApprovalConfig,
  StopConfig,
  SwitchConfig,
  WaitConfig,
} from "./config/logic-configs";
import { RouterConfig } from "./config/router-config";
import { EndConfig, StartConfig } from "./config/simple-configs";
import { ToolConfig } from "./config/tool-config";
import type { FlowEdge, FlowNode, ToolFlowNode } from "./flow-types";
import { NODE_ACCENTS } from "./nodes/base-node";

interface ConfigPanelProps {
  agentId: string;
  selected: FlowNode | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
  issues: GraphIssue[];
  settings: GraphSettings;
  agentName: string;
  agentDescription: string;
  onUpdateData: (nodeId: string, patch: Record<string, unknown>) => void;
  onDeleteNode: (nodeId: string) => void;
  onRemoveEdges: (predicate: (edge: FlowEdge) => boolean) => void;
  onSelectNode: (nodeId: string | null) => void;
  onSettingsChange: (settings: GraphSettings) => void;
  onRename: () => void;
  /** Inside the node settings modal the header row is the modal's own. */
  bare?: boolean;
}

/** Right-hand "Configure" tab: settings for the selected node, or the whole agent when nothing is selected. */
export function ConfigPanel(props: ConfigPanelProps) {
  const { selected, nodes, edges, issues, onUpdateData, onSelectNode } = props;

  if (!selected) {
    return (
      <GraphSettingsPanel
        name={props.agentName}
        description={props.agentDescription}
        settings={props.settings}
        issues={issues}
        onSettingsChange={props.onSettingsChange}
        onRename={props.onRename}
        onSelectNode={(id) => onSelectNode(id)}
      />
    );
  }

  const update = (patch: Record<string, unknown>) => onUpdateData(selected.id, patch);
  const nodeIssues = issues.filter((i) => i.nodeId === selected.id);

  let body: React.ReactNode;
  switch (selected.type) {
    case "agent": {
      const attachedTools = edges
        .filter((e) => e.source === selected.id && e.sourceHandle === HANDLES.tools)
        .map((e) => nodes.find((n) => n.id === e.target))
        .filter((n): n is ToolFlowNode => n?.type === "tool")
        .map((n) => ({ id: n.id, data: n.data }));
      body = <AgentConfig data={selected.data} attachedTools={attachedTools} onChange={update} onSelectNode={onSelectNode} />;
      break;
    }
    case "tool":
      body = <ToolConfig data={selected.data} onChange={update} />;
      break;
    case "router":
      body = (
        <RouterConfig
          data={selected.data}
          onChange={update}
          onRouteRemoved={(routeId) =>
            props.onRemoveEdges((e) => e.source === selected.id && e.sourceHandle === routeId)
          }
        />
      );
      break;
    case "start":
      body = <StartConfig data={selected.data} onChange={update} />;
      break;
    case "end":
      body = <EndConfig data={selected.data} onChange={update} />;
      break;
    case "if":
      body = <IfConfig data={selected.data} onChange={update} />;
      break;
    case "switch":
      body = (
        <SwitchConfig
          data={selected.data}
          onChange={update}
          onCaseRemoved={(caseId) =>
            props.onRemoveEdges((e) => e.source === selected.id && e.sourceHandle === caseId)
          }
        />
      );
      break;
    case "set":
      body = <SetConfig data={selected.data} onChange={update} />;
      break;
    case "code":
      body = <CodeConfig data={selected.data} onChange={update} />;
      break;
    case "wait":
      body = <WaitConfig data={selected.data} onChange={update} />;
      break;
    case "loop":
      body = <LoopConfig data={selected.data} onChange={update} />;
      break;
    case "datetime":
      body = <DatetimeConfig data={selected.data} onChange={update} />;
      break;
    case "merge":
      body = <MergeConfig data={selected.data} onChange={update} />;
      break;
    case "noop":
      body = <NoopConfig data={selected.data} onChange={update} />;
      break;
    case "stop":
      body = <StopConfig data={selected.data} onChange={update} />;
      break;
    case "approval":
      body = <ApprovalConfig data={selected.data} onChange={update} />;
      break;
    case "gmail":
      body = <GmailConfig data={selected.data} onChange={update} />;
      break;
    case "googlesheets":
      body = <GoogleSheetsConfig data={selected.data} onChange={update} />;
      break;
    case "webhook":
      body = <WebhookConfig agentId={props.agentId} nodeId={selected.id} data={selected.data} onChange={update} />;
      break;
    case "form":
      body = <FormConfig agentId={props.agentId} nodeId={selected.id} data={selected.data} onChange={update} />;
      break;
    case "classifier":
      body = (
        <ClassifierConfig
          data={selected.data}
          onChange={update}
          onCategoryRemoved={(categoryId) =>
            props.onRemoveEdges((e) => e.source === selected.id && e.sourceHandle === categoryId)
          }
        />
      );
      break;
    case "extractor":
      body = <ExtractorConfig data={selected.data} onChange={update} />;
      break;
    case "summarizer":
      body = <SummarizerConfig data={selected.data} onChange={update} />;
      break;
    case "aggregate":
      body = <AggregateConfig data={selected.data} onChange={update} />;
      break;
    case "filter":
      body = <FilterConfig data={selected.data} onChange={update} nodeId={selected.id} />;
      break;
    case "limit":
      body = <LimitConfig data={selected.data} onChange={update} />;
      break;
    case "dedupe":
      body = <DedupeConfig data={selected.data} onChange={update} />;
      break;
    case "splitout":
      body = <SplitoutConfig data={selected.data} onChange={update} />;
      break;
    case "sort":
      body = <SortConfig data={selected.data} onChange={update} />;
      break;
    case "renamekeys":
      body = <RenamekeysConfig data={selected.data} onChange={update} />;
      break;
    case "html":
      body = <HtmlConfig data={selected.data} onChange={update} />;
      break;
    case "markdown":
      body = <MarkdownConfig data={selected.data} onChange={update} />;
      break;
    case "xml":
      body = <XmlConfig data={selected.data} onChange={update} />;
      break;
    case "crypto":
      body = <CryptoConfig data={selected.data} onChange={update} />;
      break;
    case "tofile":
      body = <TofileConfig data={selected.data} onChange={update} />;
      break;
    case "fromfile":
      body = <FromfileConfig data={selected.data} onChange={update} />;
      break;
    case "compression":
      body = <CompressionConfig data={selected.data} onChange={update} />;
      break;
    case "editimage":
      body = <EditimageConfig data={selected.data} onChange={update} />;
      break;
    case "datatable":
      body = <DatatableConfig data={selected.data} onChange={update} />;
      break;
    case "evaluationtrigger":
      body = <EvaluationtriggerConfig data={selected.data} onChange={update} />;
      break;
    case "evaluation":
      body = <EvaluationConfig data={selected.data} onChange={update} />;
      break;
  }

  const accent = NODE_ACCENTS[selected.type as keyof typeof NODE_ACCENTS] ?? NODE_ACCENTS.agent;

  return (
    <div className="grid gap-6">
      {!props.bare && (
        <div className="flex items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${accent.tile}`}>{accent.label}</span>
          <code className="truncate font-mono text-[11px] text-muted-foreground">{selected.id}</code>
          <div className="ml-auto flex gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => props.onDeleteNode(selected.id)}
              aria-label="Delete node"
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2Icon />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => onSelectNode(null)} aria-label="Close panel" className="text-muted-foreground">
              <XIcon />
            </Button>
          </div>
        </div>
      )}
      {nodeIssues.length > 0 && (
        <ul className="grid gap-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs">
          {nodeIssues.map((issue, i) => (
            <li key={i} className={issue.level === "error" ? "text-destructive" : "text-amber-700 dark:text-amber-400"}>
              {issue.message}
            </li>
          ))}
        </ul>
      )}
      {body}
    </div>
  );
}
