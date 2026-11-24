"use client";

import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node } from "@xyflow/react";
import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useMemo, useRef } from "react";
import "@xyflow/react/dist/style.css";
import { graphToFlow } from "@/components/builder/flow-types";
import { nodeTypes } from "@/components/builder/nodes/flow-nodes";
import type { AgentGraph } from "@/lib/agents/schema";

/** Fit every card on screen, and never zoom in past 100%. */
const FIT = { padding: 0.25, minZoom: 0.15, maxZoom: 1, duration: 200 };

function Board({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) {
  const { fitView } = useReactFlow();
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void fitView(FIT), 60);
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [fitView, nodes, edges]);

  return (
    <div ref={frame} className="h-full min-h-0 flex-1">
      <ReactFlow
        className="h-full w-full"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={FIT}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        minZoom={0.15}
        maxZoom={1}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
      </ReactFlow>
    </div>
  );
}

/**
 * Read-only canvas of the agent that is answering, shown beside the chat.
 * Memoized: the chat re-renders on every streamed token, and fresh node objects
 * would make React Flow re-measure (and briefly hide) every node and re-fit the view.
 */
export const WorkflowPreview = memo(function WorkflowPreview({ name, graph, href }: { name: string; graph: AgentGraph; href: string }) {
  const { nodes, edges } = useMemo(() => graphToFlow(graph), [graph]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background dark:bg-[#121212]">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          Open <ExternalLinkIcon className="size-3" />
        </Link>
      </div>
      <ReactFlowProvider>
        <Board nodes={nodes} edges={edges} />
      </ReactFlowProvider>
    </div>
  );
});
