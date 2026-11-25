import { getToolCatalogEntry } from "@/lib/tools/catalog";
import type { AgentGraph, GraphEdge, GraphNode } from "./schema";
import { HANDLES } from "./schema";

export interface GraphIssue {
  level: "error" | "warning";
  message: string;
  nodeId?: string;
}

/** — Small graph helpers shared by the validator and the runtime compiler — */

export function nodeById(graph: AgentGraph, id: string): GraphNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

/** Edges leaving `nodeId` from a given handle (null/undefined handle = default "out"). */
export function edgesFrom(graph: AgentGraph, nodeId: string, handle?: string): GraphEdge[] {
  return graph.edges.filter((e) => {
    if (e.source !== nodeId) return false;
    if (handle === undefined) return true;
    return (e.sourceHandle ?? HANDLES.out) === handle;
  });
}

/** The tool nodes attached to an agent through its "tools" handle. */
export function toolsForAgent(graph: AgentGraph, agentId: string) {
  return edgesFrom(graph, agentId, HANDLES.tools)
    .map((e) => nodeById(graph, e.target))
    .filter((n): n is Extract<GraphNode, { type: "tool" }> => n?.type === "tool");
}

/* — Validation — */

/**
 * Checks a graph for problems before saving or running it.
 * Errors block a run; warnings are shown in the builder but don't block.
 */
export function validateGraph(graph: AgentGraph): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const ids = new Set(graph.nodes.map((n) => n.id));

  const starts = graph.nodes.filter((n) => n.type === "start");
  if (starts.length === 0) issues.push({ level: "error", message: "Add a Start node." });
  if (starts.length > 1) {
    for (const s of starts.slice(1)) {
      issues.push({ level: "error", message: "Only one Start node is allowed.", nodeId: s.id });
    }
  }

  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) {
      issues.push({ level: "warning", message: `Connection ${e.id} points to a missing node and will be ignored.` });
    }
  }

  for (const node of graph.nodes) {
    const incoming = graph.edges.filter((e) => e.target === node.id);

    switch (node.type) {
      case "start": {
        if (incoming.length > 0) {
          issues.push({ level: "error", message: "Nothing can connect into the Start node.", nodeId: node.id });
        }
        const out = edgesFrom(graph, node.id, HANDLES.out);
        if (out.length === 0) {
          // A workflow that starts from a Webhook/Form trigger may leave
          // Start unwired — that only blocks chat/manual runs, so warn.
          const hasTriggerEntry = graph.nodes.some((n) => n.type === "webhook" || n.type === "form");
          issues.push({
            level: hasTriggerEntry ? "warning" : "error",
            message: "Connect the Start node to the first step.",
            nodeId: node.id,
          });
        } else if (out.length > 1) {
          issues.push({ level: "error", message: "Start can only connect to one node. Use a Router to branch.", nodeId: node.id });
        }
        break;
      }
      case "webhook":
      case "form":
      case "evaluationtrigger": {
        const kindLabel =
          node.type === "webhook" ? "Webhook" : node.type === "form" ? "Form" : "Evaluation Trigger";
        if (incoming.length > 0) {
          issues.push({
            level: "error",
            message: `Nothing can connect into the ${kindLabel} node — it starts the workflow.`,
            nodeId: node.id,
          });
        }
        const out = edgesFrom(graph, node.id, HANDLES.out);
        if (out.length === 0) {
          issues.push({ level: "error", message: `Connect the ${kindLabel} node to the first step.`, nodeId: node.id });
        } else if (out.length > 1) {
          issues.push({
            level: "error",
            message: `${kindLabel} can only connect to one node. Use a Router to branch.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "agent": {
        const out = edgesFrom(graph, node.id, HANDLES.out);
        if (out.length > 1) {
          issues.push({
            level: "error",
            message: `"${node.data.label}" has ${out.length} next steps. Use a Router to branch.`,
            nodeId: node.id,
          });
        }
        for (const e of out) {
          const target = nodeById(graph, e.target);
          if (target?.type === "tool") {
            issues.push({
              level: "error",
              message: `Attach tools to the bottom "tools" handle of "${node.data.label}", not its output.`,
              nodeId: node.id,
            });
          }
        }
        const tools = toolsForAgent(graph, node.id);
        const names = new Map<string, number>();
        for (const t of tools) names.set(t.data.name, (names.get(t.data.name) ?? 0) + 1);
        for (const [name, count] of names) {
          if (count > 1) {
            issues.push({
              level: "error",
              message: `"${node.data.label}" has ${count} tools named "${name}". Tool names must be unique per agent.`,
              nodeId: node.id,
            });
          }
        }
        if (!node.data.systemPrompt.trim()) {
          issues.push({ level: "warning", message: `"${node.data.label}" has an empty system prompt.`, nodeId: node.id });
        }
        break;
      }
      case "tool": {
        if (!getToolCatalogEntry(node.data.toolId)) {
          issues.push({ level: "error", message: `Unknown tool type "${node.data.toolId}".`, nodeId: node.id });
        }
        const attached = incoming.some((e) => (e.sourceHandle ?? HANDLES.out) === HANDLES.tools);
        if (!attached) {
          issues.push({
            level: "warning",
            message: `Tool "${node.data.label}" isn't attached to any agent.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "router": {
        const routeIds = node.data.routes.map((r) => r.id);
        if (new Set(routeIds).size !== routeIds.length) {
          issues.push({ level: "error", message: `Router "${node.data.label}" has duplicate route ids.`, nodeId: node.id });
        }
        for (const handle of [...routeIds, HANDLES.defaultRoute]) {
          const out = edgesFrom(graph, node.id, handle);
          if (out.length > 1) {
            issues.push({
              level: "error",
              message: `Router "${node.data.label}" has more than one connection on a single route.`,
              nodeId: node.id,
            });
          }
        }
        // The Default route counts too: the router falls back to it when nothing else fits.
        const unconnected = [
          ...node.data.routes.filter((r) => edgesFrom(graph, node.id, r.id).length === 0).map((r) => r.label),
          ...(edgesFrom(graph, node.id, HANDLES.defaultRoute).length === 0 ? ["Default"] : []),
        ];
        if (unconnected.length > 0) {
          issues.push({
            level: "warning",
            message: `Route${unconnected.length > 1 ? "s" : ""} ${unconnected.map((label) => `"${label}"`).join(", ")} on "${node.data.label}" ${unconnected.length > 1 ? "aren't" : "isn't"} connected and will end the run without a reply.`,
            nodeId: node.id,
          });
        }
        if (node.data.mode === "keyword" && node.data.routes.every((r) => r.keywords.length === 0)) {
          issues.push({
            level: "warning",
            message: `Keyword router "${node.data.label}" has no keywords; every message takes the default route.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "end":
        break;
      case "if": {
        for (const handle of [HANDLES.trueBranch, HANDLES.falseBranch]) {
          const out = edgesFrom(graph, node.id, handle);
          if (out.length > 1) {
            issues.push({
              level: "error",
              message: `If "${node.data.label}" has more than one connection on its ${handle === HANDLES.trueBranch ? "True" : "False"} path.`,
              nodeId: node.id,
            });
          }
        }
        const unconnected = [
          ...(edgesFrom(graph, node.id, HANDLES.trueBranch).length === 0 ? ["True"] : []),
          ...(edgesFrom(graph, node.id, HANDLES.falseBranch).length === 0 ? ["False"] : []),
        ];
        if (unconnected.length > 0) {
          issues.push({
            level: "warning",
            message: `The ${unconnected.join(" and ")} path of If "${node.data.label}" isn't connected and will end the run there.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "filter": {
        for (const handle of [HANDLES.kept, HANDLES.discarded]) {
          const out = edgesFrom(graph, node.id, handle);
          if (out.length > 1) {
            issues.push({
              level: "error",
              message: `Filter "${node.data.label}" has more than one connection on its ${handle === HANDLES.kept ? "Kept" : "Discarded"} path.`,
              nodeId: node.id,
            });
          }
        }
        const unconnected = [
          ...(edgesFrom(graph, node.id, HANDLES.kept).length === 0 ? ["Kept"] : []),
          ...(edgesFrom(graph, node.id, HANDLES.discarded).length === 0 ? ["Discarded"] : []),
        ];
        if (unconnected.length > 0) {
          issues.push({
            level: "warning",
            message: `The ${unconnected.join(" and ")} path of Filter "${node.data.label}" isn't connected and will end the run there.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "switch": {
        const caseIds = node.data.cases.map((c) => c.id);
        if (new Set(caseIds).size !== caseIds.length) {
          issues.push({ level: "error", message: `Switch "${node.data.label}" has duplicate case ids.`, nodeId: node.id });
        }
        for (const handle of [...caseIds, HANDLES.defaultRoute]) {
          if (edgesFrom(graph, node.id, handle).length > 1) {
            issues.push({
              level: "error",
              message: `Switch "${node.data.label}" has more than one connection on a single case.`,
              nodeId: node.id,
            });
          }
        }
        const unconnected = [
          ...node.data.cases.filter((c) => edgesFrom(graph, node.id, c.id).length === 0).map((c) => c.label),
          ...(edgesFrom(graph, node.id, HANDLES.defaultRoute).length === 0 ? ["Default"] : []),
        ];
        if (unconnected.length > 0) {
          issues.push({
            level: "warning",
            message: `Case${unconnected.length > 1 ? "s" : ""} ${unconnected.map((l) => `"${l}"`).join(", ")} on Switch "${node.data.label}" ${unconnected.length > 1 ? "aren't" : "isn't"} connected and will end the run there.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "loop": {
        if (edgesFrom(graph, node.id, HANDLES.loopBody).length === 0) {
          issues.push({
            level: "error",
            message: `Loop "${node.data.label}" has nothing on its Loop path. Connect it to the steps that run for each item, and wire the last step back into the Loop.`,
            nodeId: node.id,
          });
        }
        if (edgesFrom(graph, node.id, HANDLES.loopBody).length > 1) {
          issues.push({
            level: "error",
            message: `Loop "${node.data.label}" has more than one connection on its Loop path.`,
            nodeId: node.id,
          });
        }
        if (edgesFrom(graph, node.id, HANDLES.loopDone).length === 0) {
          issues.push({
            level: "warning",
            message: `The Done path of Loop "${node.data.label}" isn't connected; the run will end after the last item.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "classifier": {
        const catIds = node.data.categories.map((c) => c.id);
        if (new Set(catIds).size !== catIds.length) {
          issues.push({ level: "error", message: `Text Classifier "${node.data.label}" has duplicate category ids.`, nodeId: node.id });
        }
        const handles = [...catIds, ...(node.data.whenNoMatch === "other" ? [HANDLES.other] : [])];
        for (const handle of handles) {
          if (edgesFrom(graph, node.id, handle).length > 1) {
            issues.push({
              level: "error",
              message: `Text Classifier "${node.data.label}" has more than one connection on a single category.`,
              nodeId: node.id,
            });
          }
        }
        const unconnected = node.data.categories.filter((c) => edgesFrom(graph, node.id, c.id).length === 0).map((c) => c.label);
        if (unconnected.length > 0) {
          issues.push({
            level: "warning",
            message: `Categor${unconnected.length > 1 ? "ies" : "y"} ${unconnected.map((l) => `"${l}"`).join(", ")} on Text Classifier "${node.data.label}" ${unconnected.length > 1 ? "aren't" : "isn't"} connected and will end the run there.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "extractor":
      case "summarizer":
      case "aggregate":
      case "limit":
      case "dedupe":
      case "splitout": {
        if (edgesFrom(graph, node.id, HANDLES.out).length > 1) {
          issues.push({
            level: "error",
            message: `"${node.data.label}" has more than one next step. Use a Router, If or Switch to branch.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "evaluation": {
        if (node.data.operation === "checkevaluating") {
          for (const handle of [HANDLES.evaluationBranch, HANDLES.normalBranch]) {
            if (edgesFrom(graph, node.id, handle).length > 1) {
              issues.push({
                level: "error",
                message: `"${node.data.label}" has more than one connection on its ${handle === HANDLES.evaluationBranch ? "Evaluation" : "Normal"} path.`,
                nodeId: node.id,
              });
            }
          }
          const unconnected = [
            ...(edgesFrom(graph, node.id, HANDLES.evaluationBranch).length === 0 ? ["Evaluation"] : []),
            ...(edgesFrom(graph, node.id, HANDLES.normalBranch).length === 0 ? ["Normal"] : []),
          ];
          if (unconnected.length > 0) {
            issues.push({
              level: "warning",
              message: `The ${unconnected.join(" and ")} path of "${node.data.label}" isn't connected and will end the run there.`,
              nodeId: node.id,
            });
          }
        } else if (edgesFrom(graph, node.id, HANDLES.out).length > 1) {
          issues.push({
            level: "error",
            message: `"${node.data.label}" has more than one next step. Use a Router, If or Switch to branch.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "sort":
      case "renamekeys":
      case "html":
      case "markdown":
      case "xml":
      case "crypto":
      case "tofile":
      case "fromfile":
      case "compression":
      case "editimage":
      case "datatable":
      case "googlesheets":
      case "set":
      case "code":
      case "wait":
      case "datetime":
      case "merge":
      case "noop": {
        if (edgesFrom(graph, node.id, HANDLES.out).length > 1) {
          issues.push({
            level: "error",
            message: `"${node.data.label}" has more than one next step. Use a Router, If or Switch to branch.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "stop":
        break;
      case "gmail": {
        const sendOp = node.data.operation === "send" || node.data.operation === "reply";
        if (!sendOp) {
          if (edgesFrom(graph, node.id, HANDLES.out).length > 1) {
            issues.push({
              level: "error",
              message: `"${node.data.label}" has more than one next step. Use a Router, If or Switch to branch.`,
              nodeId: node.id,
            });
          }
          break;
        }
        // Sending steps park for approval: they branch like an approval.
        for (const handle of [HANDLES.approved, HANDLES.rejected]) {
          if (edgesFrom(graph, node.id, handle).length > 1) {
            issues.push({
              level: "error",
              message: `"${node.data.label}" has more than one step on its ${handle} output.`,
              nodeId: node.id,
            });
          }
        }
        if (edgesFrom(graph, node.id, HANDLES.approved).length === 0) {
          issues.push({
            level: "warning",
            message: `"${node.data.label}" has nothing on its Approved output — after the email is sent the run will end.`,
            nodeId: node.id,
          });
        }
        if (!node.data.credentialId) {
          issues.push({
            level: "warning",
            message: `"${node.data.label}" has no Gmail account connected yet. Open the step and connect one.`,
            nodeId: node.id,
          });
        }
        break;
      }
      case "approval": {
        for (const handle of [HANDLES.approved, HANDLES.rejected]) {
          if (edgesFrom(graph, node.id, handle).length > 1) {
            issues.push({
              level: "error",
              message: `"${node.data.label}" has more than one step on its ${handle} output.`,
              nodeId: node.id,
            });
          }
        }
        if (edgesFrom(graph, node.id, HANDLES.approved).length === 0) {
          issues.push({
            level: "warning",
            message: `"${node.data.label}" has nothing on its Approved output — approving will end the run.`,
            nodeId: node.id,
          });
        }
        if (edgesFrom(graph, node.id, HANDLES.rejected).length === 0) {
          issues.push({
            level: "warning",
            message: `"${node.data.label}" has nothing on its Rejected output — rejecting will end the run.`,
            nodeId: node.id,
          });
        }
        break;
      }
    }
  }

  // Reachability: warn about flow nodes no entry node can reach. Entry
  // nodes are Start plus the trigger nodes (Webhook / Form / …).
  if (starts.length === 1) {
    const entryIds = graph.nodes
      .filter((n) => n.type === "start" || n.type === "webhook" || n.type === "form")
      .map((n) => n.id);
    const reachable = new Set<string>(entryIds);
    const queue = [...entryIds];
    while (queue.length) {
      const current = queue.shift()!;
      for (const e of graph.edges) {
        if (e.source === current && !reachable.has(e.target)) {
          reachable.add(e.target);
          queue.push(e.target);
        }
      }
    }
    for (const node of graph.nodes) {
      if (node.type !== "start" && node.type !== "tool" && !reachable.has(node.id)) {
        issues.push({ level: "warning", message: `"${node.data.label}" can't be reached from Start.`, nodeId: node.id });
      }
    }
  }

  // A flow needs at least one step that does something: an Agent, or a
  // logic block (a pure-logic flow returns the last step's text).
  const hasWorker = graph.nodes.some(
    (n) => n.type !== "start" && n.type !== "end" && n.type !== "tool" && n.type !== "webhook" && n.type !== "form",
  );
  if (!hasWorker) {
    issues.push({ level: "error", message: "Add at least one Agent or logic step." });
  }

  return issues;
}
