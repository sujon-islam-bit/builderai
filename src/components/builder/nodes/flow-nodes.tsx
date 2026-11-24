"use client";

import { Handle, type NodeProps, Position, useUpdateNodeInternals } from "@xyflow/react";
import { BotIcon, BrainIcon, DatabaseIcon, GitForkIcon, PlayIcon, SquareIcon, WrenchIcon } from "lucide-react";
import { memo, useEffect } from "react";
import { getModelInfo } from "@/lib/agents/models";
import { HANDLES } from "@/lib/agents/schema";
import { getToolCatalogEntry } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import type { AgentFlowNode, EndFlowNode, RouterFlowNode, StartFlowNode, ToolFlowNode } from "../flow-types";
import { toolIcon } from "../tool-icons";
import { BaseNode, HandleLabel } from "./base-node";

/* ── Start ── */

export const StartNode = memo(function StartNode({ id, data, selected }: NodeProps<StartFlowNode>) {
  return (
    <BaseNode id={id} kind="start" icon={PlayIcon} title={data.label} selected={selected} className="w-48">
      {data.welcomeMessage && (
        <p className="line-clamp-2 border-t px-3 py-2 text-xs text-muted-foreground">&quot;{data.welcomeMessage}&quot;</p>
      )}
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
      className="w-56"
    >
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
      <div className="grid border-t py-1">
        {rows.map((row) => (
          <div key={row.id} className="relative flex items-center justify-end px-3 py-1.5">
            <span className={cn("truncate text-xs", row.id === HANDLES.defaultRoute && "text-muted-foreground italic")}>
              {row.label}
            </span>
            <Handle type="source" position={Position.Right} id={row.id} className="border-sky-500/70!" />
          </div>
        ))}
      </div>
    </BaseNode>
  );
});

/* ── End ── */

export const EndNode = memo(function EndNode({ id, data, selected }: NodeProps<EndFlowNode>) {
  return (
    <BaseNode id={id} kind="end" icon={SquareIcon} title={data.label} selected={selected} className="w-40">
      <Handle type="target" position={Position.Left} id={HANDLES.in} />
    </BaseNode>
  );
});

export const nodeTypes = {
  start: StartNode,
  agent: AgentNode,
  tool: ToolNode,
  router: RouterNode,
  end: EndNode,
};
