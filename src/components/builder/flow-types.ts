import type { Edge, Node, XYPosition } from "@xyflow/react";
import {
  agentGraphSchema,
  type AgentGraph,
  type AggregateNodeData,
  type CompressionNodeData,
  type CryptoNodeData,
  type EditimageNodeData,
  type DatatableNodeData,
  type EvaluationNodeData,
  type EvaluationtriggerNodeData,
  type FromfileNodeData,
  type TofileNodeData,
  type DedupeNodeData,
  type FilterNodeData,
  type HtmlNodeData,
  type LimitNodeData,
  type MarkdownNodeData,
  type RenamekeysNodeData,
  type SortNodeData,
  type SplitoutNodeData,
  type XmlNodeData,
  type AgentNodeData,
  type ApprovalNodeData,
  type CodeNodeData,
  type DatetimeNodeData,
  type EndNodeData,
  type FormNodeData,
  type GmailNodeData,
  type GoogleSheetsNodeData,
  type GraphSettings,
  type IfNodeData,
  type InfoExtractorNodeData,
  type LoopNodeData,
  type MergeNodeData,
  type NodeKind,
  type NoopNodeData,
  type RouterNodeData,
  type SetNodeData,
  type StartNodeData,
  type StickyNoteColor,
  type StopNodeData,
  type SummarizerNodeData,
  type SwitchNodeData,
  type TextClassifierNodeData,
  type ToolNodeData,
  type WaitNodeData,
  type WebhookNodeData,
} from "@/lib/agents/schema";

/** React Flow node types, one per canvas node kind. */
export type StartFlowNode = Node<StartNodeData, "start">;
export type AgentFlowNode = Node<AgentNodeData, "agent">;
export type ToolFlowNode = Node<ToolNodeData, "tool">;
export type RouterFlowNode = Node<RouterNodeData, "router">;
export type EndFlowNode = Node<EndNodeData, "end">;
export type IfFlowNode = Node<IfNodeData, "if">;
export type SwitchFlowNode = Node<SwitchNodeData, "switch">;
export type SetFlowNode = Node<SetNodeData, "set">;
export type CodeFlowNode = Node<CodeNodeData, "code">;
export type WaitFlowNode = Node<WaitNodeData, "wait">;
export type LoopFlowNode = Node<LoopNodeData, "loop">;
export type DatetimeFlowNode = Node<DatetimeNodeData, "datetime">;
export type MergeFlowNode = Node<MergeNodeData, "merge">;
export type NoopFlowNode = Node<NoopNodeData, "noop">;
export type StopFlowNode = Node<StopNodeData, "stop">;
export type ApprovalFlowNode = Node<ApprovalNodeData, "approval">;
export type GmailFlowNode = Node<GmailNodeData, "gmail">;
export type GoogleSheetsFlowNode = Node<GoogleSheetsNodeData, "googlesheets">;
export type ClassifierFlowNode = Node<TextClassifierNodeData, "classifier">;
export type ExtractorFlowNode = Node<InfoExtractorNodeData, "extractor">;
export type SummarizerFlowNode = Node<SummarizerNodeData, "summarizer">;
export type AggregateFlowNode = Node<AggregateNodeData, "aggregate">;
export type FilterFlowNode = Node<FilterNodeData, "filter">;
export type LimitFlowNode = Node<LimitNodeData, "limit">;
export type DedupeFlowNode = Node<DedupeNodeData, "dedupe">;
export type SplitoutFlowNode = Node<SplitoutNodeData, "splitout">;
export type SortFlowNode = Node<SortNodeData, "sort">;
export type RenamekeysFlowNode = Node<RenamekeysNodeData, "renamekeys">;
export type HtmlFlowNode = Node<HtmlNodeData, "html">;
export type MarkdownFlowNode = Node<MarkdownNodeData, "markdown">;
export type XmlFlowNode = Node<XmlNodeData, "xml">;
export type CryptoFlowNode = Node<CryptoNodeData, "crypto">;
export type TofileFlowNode = Node<TofileNodeData, "tofile">;
export type FromfileFlowNode = Node<FromfileNodeData, "fromfile">;
export type CompressionFlowNode = Node<CompressionNodeData, "compression">;
export type EditimageFlowNode = Node<EditimageNodeData, "editimage">;
export type DatatableFlowNode = Node<DatatableNodeData, "datatable">;
export type EvaluationtriggerFlowNode = Node<EvaluationtriggerNodeData, "evaluationtrigger">;
export type EvaluationFlowNode = Node<EvaluationNodeData, "evaluation">;
export type WebhookFlowNode = Node<WebhookNodeData, "webhook">;
/** Data carried by a sticky-note canvas node (kept apart from graph nodes: notes never run). */
export interface StickyNoteData {
  text: string;
  color: StickyNoteColor;
  [key: string]: unknown;
}
export type NoteFlowNode = Node<StickyNoteData, "note">;
export type FormFlowNode = Node<FormNodeData, "form">;
export type FlowNode =
  | StartFlowNode
  | AgentFlowNode
  | ToolFlowNode
  | RouterFlowNode
  | EndFlowNode
  | IfFlowNode
  | SwitchFlowNode
  | SetFlowNode
  | CodeFlowNode
  | WaitFlowNode
  | LoopFlowNode
  | DatetimeFlowNode
  | MergeFlowNode
  | NoopFlowNode
  | StopFlowNode
  | ApprovalFlowNode
  | GmailFlowNode
  | GoogleSheetsFlowNode
  | WebhookFlowNode
  | FormFlowNode
  | ClassifierFlowNode
  | ExtractorFlowNode
  | SummarizerFlowNode
  | AggregateFlowNode
  | FilterFlowNode
  | LimitFlowNode
  | DedupeFlowNode
  | SplitoutFlowNode
  | SortFlowNode
  | RenamekeysFlowNode
  | HtmlFlowNode
  | MarkdownFlowNode
  | XmlFlowNode
  | CryptoFlowNode
  | TofileFlowNode
  | FromfileFlowNode
  | CompressionFlowNode
  | EditimageFlowNode
  | DatatableFlowNode
  | EvaluationtriggerFlowNode
  | EvaluationFlowNode
  | NoteFlowNode;
export type FlowEdge = Edge;
/** Drag-and-drop payload from the palette. */
export const DND_MIME = "application/x-builderai-node";
export interface PaletteItem {
  kind: NodeKind;
  toolId?: string;
}

export function newNodeId(kind: NodeKind) {
  return `${kind}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Database graph → React Flow state. */
export function graphToFlow(graph: AgentGraph): { nodes: FlowNode[]; edges: FlowEdge[] } {
  return {
    nodes: [
      ...graph.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
      ...graph.notes.map((n) => ({
        id: n.id,
        type: "note" as const,
        position: { x: n.x, y: n.y },
        width: n.w,
        height: n.h,
        data: { text: n.text, color: n.color },
      })),
    ] as FlowNode[],
    edges: graph.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
    })),
  };
}

/**
 * React Flow state → database graph.
 * Only persistent fields are kept (no selection, measured sizes, etc.), and
 * positions are rounded so dragging a node by a sub-pixel isn't a "change".
 */
export function flowToGraph(nodes: FlowNode[], edges: FlowEdge[], settings: GraphSettings): AgentGraph {
  const flowNodes = nodes.filter((n) => n.type !== "note");
  const ids = new Set(flowNodes.map((n) => n.id));
  return {
    version: 1,
    settings,
    notes: nodes
      .filter((n) => n.type === "note")
      .map((n) => ({
        id: n.id,
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        w: Math.round(n.width ?? n.measured?.width ?? 260),
        h: Math.round(n.height ?? n.measured?.height ?? 160),
        color: (n.data as StickyNoteData).color,
        text: (n.data as StickyNoteData).text,
      })),
    nodes: flowNodes.map(
      (n) =>
        ({
          id: n.id,
          type: n.type,
          position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
          data: n.data,
        }) as AgentGraph["nodes"][number],
    ),
    edges: edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
      })),
  };
}
/** Rough node footprint before React Flow has measured it (see the w-* classes in nodes/flow-nodes.tsx). */
const NODE_SIZE: Record<NodeKind, { width: number; height: number }> = {
  start: { width: 192, height: 64 },
  agent: { width: 256, height: 140 },
  tool: { width: 208, height: 96 },
  router: { width: 224, height: 150 },
  end: { width: 160, height: 56 },
  if: { width: 224, height: 130 },
  switch: { width: 224, height: 150 },
  set: { width: 208, height: 96 },
  code: { width: 208, height: 96 },
  wait: { width: 192, height: 80 },
  loop: { width: 224, height: 130 },
  datetime: { width: 208, height: 96 },
  merge: { width: 176, height: 64 },
  noop: { width: 176, height: 64 },
  stop: { width: 192, height: 80 },
  approval: { width: 224, height: 130 },
  gmail: { width: 224, height: 130 },
  googlesheets: { width: 224, height: 130 },
  webhook: { width: 224, height: 130 },
  form: { width: 224, height: 130 },
  classifier: { width: 224, height: 150 },
  extractor: { width: 224, height: 130 },
  summarizer: { width: 224, height: 130 },
  aggregate: { width: 224, height: 130 },
  filter: { width: 224, height: 150 },
  limit: { width: 224, height: 130 },
  dedupe: { width: 224, height: 130 },
  splitout: { width: 224, height: 130 },
  sort: { width: 224, height: 130 },
  renamekeys: { width: 224, height: 130 },
  html: { width: 224, height: 130 },
  markdown: { width: 224, height: 130 },
  xml: { width: 224, height: 130 },
  crypto: { width: 224, height: 130 },
  tofile: { width: 224, height: 130 },
  fromfile: { width: 224, height: 130 },
  compression: { width: 224, height: 130 },
  editimage: { width: 224, height: 130 },
  datatable: { width: 224, height: 130 },
  evaluationtrigger: { width: 224, height: 130 },
  evaluation: { width: 224, height: 130 },
};

/**
 * The spot closest to `at` where a new `kind` node doesn't cover an existing
 * node, searched on a 40px grid around `at`. Keeps new nodes from landing on
 * top of others, e.g. in the middle of the canvas after a click-add.
 */
export function findFreePosition(nodes: FlowNode[], kind: NodeKind, at: XYPosition): XYPosition {
  const size = NODE_SIZE[kind];
  const gap = 24;
  const boxes = nodes.map((n) => {
    const fallback = (NODE_SIZE as Record<string, { width: number; height: number }>)[n.type ?? "agent"] ?? NODE_SIZE.agent;
    return {
      x: n.position.x,
      y: n.position.y,
      width: n.measured?.width ?? fallback.width,
      height: n.measured?.height ?? fallback.height,
    };
  });
  const isFree = (x: number, y: number) =>
    boxes.every(
      (b) =>
        x + size.width + gap <= b.x ||
        b.x + b.width + gap <= x ||
        y + size.height + gap <= b.y ||
        b.y + b.height + gap <= y,
    );
  // Candidate offsets, nearest first; on a tie prefer right, then down.
  const step = 40;
  const radius = 15;
  const offsets: XYPosition[] = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) offsets.push({ x: dx * step, y: dy * step });
  }
  offsets.sort((a, b) => a.x ** 2 + a.y ** 2 - (b.x ** 2 + b.y ** 2) || b.x - a.x || b.y - a.y);

  for (const offset of offsets) {
    // Snap to the canvas grid (snapGrid in agent-builder.tsx).
    const x = Math.round((at.x + offset.x) / 10) * 10;
    const y = Math.round((at.y + offset.y) / 10) * 10;
    if (isFree(x, y)) return { x, y };
  }
  return at;
}

/** Validate before sending to the server; returns a readable error. */
export function checkGraphShape(graph: AgentGraph): string | null {
  const result = agentGraphSchema.safeParse(graph);
  if (result.success) return null;
  const issue = result.error.issues[0];
  return `${issue.path.join(".")}: ${issue.message}`;
}
