"use client";

import { createContext, useContext } from "react";
import type { GraphIssue } from "@/lib/agents/validate";

export type NodeRunStatus = "running" | "done" | "error";

interface BuilderContextValue {
  /** Live status of each node during a test-chat run (drives the glow on the canvas) */
  nodeStatus: Record<string, NodeRunStatus>;
  /** Validation issues per node id */
  issuesByNode: Record<string, GraphIssue[]>;
}

export const BuilderContext = createContext<BuilderContextValue>({ nodeStatus: {}, issuesByNode: {} });
export function useNodeUiState(nodeId: string) {
  const { nodeStatus, issuesByNode } = useContext(BuilderContext);
  return { status: nodeStatus[nodeId], issues: issuesByNode[nodeId] ?? [] };
}
