"use client";

import { createContext, useContext } from "react";
import type { GraphIssue } from "@/lib/agents/validate";

export type NodeRunStatus = "running" | "done" | "error";

interface BuilderContextValue {
  /** Live status of each node during a test-chat run (drives the glow on the canvas) */
  nodeStatus: Record<string, NodeRunStatus>;
  /** Validation issues per node id */
  issuesByNode: Record<string, GraphIssue[]>;
  /** Node-level actions for the selected-node floating toolbar */
  onDuplicateNode?: (nodeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  /** Patch a node's data in place (sticky notes edit their text/colour through this) */
  onUpdateNodeData?: (nodeId: string, patch: Record<string, unknown>) => void;
}

export const BuilderContext = createContext<BuilderContextValue>({ nodeStatus: {}, issuesByNode: {} });
export function useNodeUiState(nodeId: string) {
  const { nodeStatus, issuesByNode } = useContext(BuilderContext);
  return { status: nodeStatus[nodeId], issues: issuesByNode[nodeId] ?? [] };
}

export function useNodeActions() {
  const { onDuplicateNode, onDeleteNode, onUpdateNodeData } = useContext(BuilderContext);
  return { onDuplicateNode, onDeleteNode, onUpdateNodeData };
}
