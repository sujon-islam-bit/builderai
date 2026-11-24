import "server-only";

import type { ToolNodeData } from "@/lib/agents/schema";
import { calculatorTool } from "./calculator";
import { currentTimeTool } from "./current-time";
import { httpRequestTool } from "./http-request";
import type { ResolvedTool, ToolImplementation, ToolResolveContext } from "./types";
import { weatherTool } from "./weather";
import { webSearchTool } from "./web-search";

/**
 * Server-side tool registry. Register new tools here (see catalog.ts for the
 * full "adding a tool" checklist).
 */
const TOOL_IMPLEMENTATIONS: ToolImplementation[] = [
  calculatorTool,
  webSearchTool,
  httpRequestTool,
  weatherTool,
  currentTimeTool,
];

const registry = new Map(TOOL_IMPLEMENTATIONS.map((tool) => [tool.id, tool]));

export function resolveTool(node: ToolNodeData, ctx: ToolResolveContext): ResolvedTool {
  const implementation = registry.get(node.toolId);
  if (!implementation) throw new Error(`No implementation registered for tool "${node.toolId}"`);
  return implementation.resolve(node, ctx);
}

export { ToolInputError } from "./types";
export type { ClientTool, ResolvedTool, ServerTool } from "./types";
