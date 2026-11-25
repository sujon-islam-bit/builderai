"use client";

import "@xyflow/react/dist/style.css";

import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider } from "@xyflow/react";
import type { AgentGraph } from "@/lib/agents/schema";
import { graphToFlow } from "./flow-types";
import { nodeTypes } from "./nodes/flow-nodes";

/**
 * A look-but-don't-touch picture of a workflow graph — used where the user
 * should see the shape of a flow without editing it (template previews,
 * version history renders its own copy).
 */
export function ReadOnlyCanvas({ graph }: { graph: AgentGraph }) {
  const flow = graphToFlow(graph);
  return (
    <ReactFlowProvider>
      <ReactFlow
        nodes={flow.nodes}
        edges={flow.edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={2}
      >
        <Background variant={BackgroundVariant.Dots} gap={28} size={1.1} />
      </ReactFlow>
    </ReactFlowProvider>
  );
}
