import "server-only";

import { END, START, StateGraph } from "@langchain/langgraph";
import type { AgentGraph } from "@/lib/agents/schema";
import { HANDLES } from "@/lib/agents/schema";
import { edgesFrom, nodeById, toolsForAgent } from "@/lib/agents/validate";
import { resolveTool } from "@/lib/tools/server";
import { createAgentNode } from "./nodes/agent-node";
import { createClassifierNode, createExtractorNode, createSummarizerNode } from "./nodes/ai-nodes";
import {
  createAggregateNode,
  createApprovalNode,
  createCodeNode,
  createDatetimeNode,
  createIfNode,
  createLoopNode,
  createPassThroughNode,
  createSetNode,
  createStopNode,
  createSwitchNode,
  createWaitNode,
} from "./nodes/logic-nodes";
import {
  createCryptoNode,
  createDedupeNode,
  createFilterNode,
  createHtmlNode,
  createLimitNode,
  createMarkdownNode,
  createRenamekeysNode,
  createSortNode,
  createSplitoutNode,
  createXmlNode,
} from "./nodes/data-nodes";
import { createCompressionNode, createEditimageNode, createFromfileNode, createTofileNode } from "./nodes/file-nodes";
import { createGmailNode } from "./nodes/gmail-node";
import { createGoogleSheetsNode } from "./nodes/googlesheets-node";
import { createDatatableNode } from "./nodes/datatable-node";
import { createEvaluationNode } from "./nodes/evaluation-node";
import { createEndNode, createRouterNode } from "./nodes/router-node";
import { createToolsNode } from "./nodes/tools-node";
import { RunState, type RunStateType } from "./state";
import type { AttachedTool, RuntimeContext } from "./types";

/**
 * Canvas -> LangGraph compiler.
 *
 * Mapping:
 * Start node        -> edge from LangGraph's START
 * Agent node        -> "agent__<id>" node (one streamed Claude turn)
 *   + its tools     -> "tools__<id>" node, with a conditional edge
 *   agent -> tools (Claude asked for a tool) | next step,
 *   and tools -> agent (loop until Claude answers)
 * Router node       -> "router__<id>" node + conditional edge on the chosen route
 * End node          -> "end__<id>" node -> LangGraph END
 *   (no outgoing edge -> END)
 *
 * The graph is compiled fresh on every run, so edits on the canvas apply immediately.
 */
export function compileAgentGraph(graph: AgentGraph, ctx: RuntimeContext) {
  // LangGraph node names are prefixed so a canvas id can never collide with a state key.
  const agentKey = (id: string) => `agent__${id}`;
  const toolsKey = (id: string) => `tools__${id}`;
  const keyFor = (id: string): string => {
    const node = nodeById(graph, id);
    if (!node) return END;
    // Evaluation: "Check If Evaluating" branches; the other operations are
    // plain steps. The evaluation trigger is an entry node, never a target
    // (it falls through to END like the Webhook/Form triggers).
    if (node.type === "evaluation") {
      return node.data.operation === "checkevaluating" ? `branch__${id}` : `logic__${id}`;
    }
    switch (node.type) {
      case "agent":
        return agentKey(id);
      case "router":
        return `router__${id}`;
      case "end":
        return `end__${id}`;
      case "if":
      case "switch":
      case "loop":
      case "classifier":
      case "filter":
        return `branch__${id}`;
      case "extractor":
      case "summarizer":
      case "aggregate":
        return `ai__${id}`;
      case "set":
      case "code":
      case "wait":
      case "datetime":
      case "merge":
      case "noop":
      case "limit":
      case "dedupe":
      case "splitout":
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
        return `logic__${id}`;
      case "stop":
        return `stop__${id}`;
      case "approval":
        return `approval__${id}`;
      case "gmail":
        return `gmail__${id}`;
      default:
        return END; // tools and start are never flow targets (validation enforces this)
    }
  };

  /** Where does the flow go from `nodeId` through `handle`? */
  const targetOf = (nodeId: string, handle: string) => {
    const e = edgesFrom(graph, nodeId, handle)[0];
    return e ? keyFor(e.target) : END;
  };

  const start = graph.nodes.find((n) => n.type === "start");
  if (!start) throw new Error("The graph has no Start node.");
  // A trigger-started run (Webhook / Form) enters at its trigger node
  // instead of Start; the trigger node itself is never a compiled step.
  const entryNode = ctx.entryNodeId ? (nodeById(graph, ctx.entryNodeId) ?? start) : start;

  // Only compile the nodes this segment can actually reach in the COMPILED
  // topology: LangGraph rejects unreachable nodes. An approval step ends a
  // segment, so the steps behind it are compiled at decision time instead —
  // a resumed run enters at the approval's chosen output and skips the rest.
  // A Gmail send step resumes INTO itself: the decision re-enters the node,
  // which then performs the send and continues down its Approved output.
  const resumeGmailApproved =
    ctx.resume && nodeById(graph, ctx.resume.nodeId)?.type === "gmail" && ctx.resume.handle === HANDLES.approved;
  const entryEdge = ctx.resume
    ? edgesFrom(graph, ctx.resume.nodeId, ctx.resume.handle)[0]
    : edgesFrom(graph, entryNode.id, HANDLES.out)[0];
  const reachable = new Set<string>();
  const queue = resumeGmailApproved ? [ctx.resume!.nodeId] : entryEdge ? [entryEdge.target] : [];
  while (queue.length) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = nodeById(graph, id);
    if (!node) continue;
    // A segment ends at these, so nothing behind them is compiled now.
    // A Gmail send step also ends a segment (it parks for approval) —
    // unless this compile IS its approved resume, which continues down
    // the Approved output.
    const isGmailSend = node.type === "gmail" && (node.data.operation === "send" || node.data.operation === "reply");
    const isResumedGmail = isGmailSend && ctx.resume?.nodeId === node.id && ctx.resume.handle === HANDLES.approved;
    if (node.type === "approval" || node.type === "stop" || node.type === "end" || (isGmailSend && !isResumedGmail)) continue;
    const handles =
      node.type === "if"
        ? [HANDLES.trueBranch, HANDLES.falseBranch]
        : node.type === "switch"
          ? [...node.data.cases.map((c) => c.id), HANDLES.defaultRoute]
          : node.type === "loop"
            ? [HANDLES.loopBody, HANDLES.loopDone]
            : node.type === "router"
              ? [...node.data.routes.map((r) => r.id), HANDLES.defaultRoute]
              : node.type === "classifier"
                ? [...node.data.categories.map((c) => c.id), HANDLES.other]
                : node.type === "filter"
                  ? [HANDLES.kept, HANDLES.discarded]
                  : node.type === "evaluation" && node.data.operation === "checkevaluating"
                    ? [HANDLES.evaluationBranch, HANDLES.normalBranch]
              : isResumedGmail
                ? [HANDLES.approved]
                : [HANDLES.out];
    for (const h of handles) {
      for (const e of edgesFrom(graph, id, h)) {
        if (!reachable.has(e.target)) queue.push(e.target);
      }
    }
  }

  // 'string' node names: our graph is built dynamically from user data.
  const builder = new StateGraph<typeof RunState.spec, RunStateType, typeof RunState.Update, string>(RunState);

  for (const node of graph.nodes) {
    if (!reachable.has(node.id)) continue;

    if (node.type === "agent") {
      const tools: AttachedTool[] = toolsForAgent(graph, node.id)
        .filter((t) => !ctx.toolFilter || ctx.toolFilter(t.data.toolId))
        .map((t) => ({
          nodeId: t.id,
          tool: resolveTool(t.data, { model: node.data.model }),
        }));
      const next = targetOf(node.id, HANDLES.out);
      builder.addNode(agentKey(node.id), createAgentNode({ nodeId: node.id, data: node.data, tools, ctx }));

      if (tools.some((t) => t.tool.kind === "client")) {
        builder.addNode(
          toolsKey(node.id),
          createToolsNode({ agentNodeId: node.id, maxToolCalls: node.data.maxToolCalls, tools, ctx }),
        );
        builder.addConditionalEdges(
          agentKey(node.id),
          (state: RunStateType) => (state.pendingToolUse[node.id] ? "tools" : "next"),
          { tools: toolsKey(node.id), next },
        );
        builder.addEdge(toolsKey(node.id), agentKey(node.id));
      } else {
        builder.addEdge(agentKey(node.id), next);
      }
    }

    if (node.type === "router") {
      const routeIds = [...node.data.routes.map((r) => r.id), HANDLES.defaultRoute];
      const pathMap = Object.fromEntries(routeIds.map((routeId) => [routeId, targetOf(node.id, routeId)]));
      // Routes that finish the run right away, so the router can tell the user why no reply follows.
      const endings = new Map<string, "unconnected" | "end">();
      for (const routeId of routeIds) {
        if (pathMap[routeId] === END) endings.set(routeId, "unconnected");
        else if (pathMap[routeId].startsWith("end__")) endings.set(routeId, "end");
      }
      builder.addNode(`router__${node.id}`, createRouterNode({ nodeId: node.id, data: node.data, ctx, endings }));
      builder.addConditionalEdges(
        `router__${node.id}`,
        (state: RunStateType) => state.routeChoice[node.id] ?? HANDLES.defaultRoute,
        pathMap,
      );
    }

    if (node.type === "end") {
      builder.addNode(`end__${node.id}`, createEndNode(node.id, node.data.label));
      builder.addEdge(`end__${node.id}`, END);
    }

    /* — Logic blocks (Batch 1): plain steps, branches and the loop — */

    if (node.type === "if") {
      const key = `branch__${node.id}`;
      builder.addNode(key, createIfNode({ nodeId: node.id, data: node.data }));
      builder.addConditionalEdges(key, (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.falseBranch, {
        [HANDLES.trueBranch]: targetOf(node.id, HANDLES.trueBranch),
        [HANDLES.falseBranch]: targetOf(node.id, HANDLES.falseBranch),
      });
    }

    if (node.type === "switch") {
      const key = `branch__${node.id}`;
      const handleIds = [...node.data.cases.map((c) => c.id), HANDLES.defaultRoute];
      const pathMap = Object.fromEntries(handleIds.map((h) => [h, targetOf(node.id, h)]));
      builder.addNode(key, createSwitchNode({ nodeId: node.id, data: node.data }));
      builder.addConditionalEdges(
        key,
        (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.defaultRoute,
        pathMap,
      );
    }

    if (node.type === "classifier") {
      const key = `branch__${node.id}`;
      const handleIds = [...node.data.categories.map((c) => c.id), HANDLES.other];
      const pathMap = Object.fromEntries(
        handleIds.map((h) => [
          h,
          // "Discard" on no match ends the run; "Other" follows its wire (or ends, unwired).
          h === HANDLES.other && node.data.whenNoMatch === "discard" ? END : targetOf(node.id, h),
        ]),
      );
      builder.addNode(key, createClassifierNode({ nodeId: node.id, data: node.data, ctx }));
      builder.addConditionalEdges(
        key,
        (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.other,
        pathMap,
      );
    }

    if (node.type === "filter") {
      const key = `branch__${node.id}`;
      builder.addNode(key, createFilterNode({ nodeId: node.id, data: node.data }));
      builder.addConditionalEdges(key, (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.kept, {
        [HANDLES.kept]: targetOf(node.id, HANDLES.kept),
        [HANDLES.discarded]: targetOf(node.id, HANDLES.discarded),
      });
    }

    if (node.type === "loop") {
      const key = `branch__${node.id}`;
      builder.addNode(key, createLoopNode({ nodeId: node.id, data: node.data }));
      builder.addConditionalEdges(key, (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.loopDone, {
        [HANDLES.loopBody]: targetOf(node.id, HANDLES.loopBody),
        [HANDLES.loopDone]: targetOf(node.id, HANDLES.loopDone),
      });
    }

    if (node.type === "set" || node.type === "code" || node.type === "wait" || node.type === "datetime" || node.type === "merge" || node.type === "noop") {
      const key = `logic__${node.id}`;
      const factory =
        node.type === "set"
          ? createSetNode({ nodeId: node.id, data: node.data })
          : node.type === "code"
            ? createCodeNode({ nodeId: node.id, data: node.data, ctx })
            : node.type === "wait"
              ? createWaitNode({ nodeId: node.id, data: node.data, ctx })
              : node.type === "datetime"
                ? createDatetimeNode({ nodeId: node.id, data: node.data })
                : createPassThroughNode(node.type, { nodeId: node.id, label: node.data.label });
      builder.addNode(key, factory);
      builder.addEdge(key, targetOf(node.id, HANDLES.out));
    }

    if (node.type === "extractor" || node.type === "summarizer" || node.type === "aggregate") {
      const key = `ai__${node.id}`;
      const factory =
        node.type === "extractor"
          ? createExtractorNode({ nodeId: node.id, data: node.data, ctx })
          : node.type === "summarizer"
            ? createSummarizerNode({ nodeId: node.id, data: node.data, ctx })
            : createAggregateNode({ nodeId: node.id, data: node.data });
      builder.addNode(key, factory);
      builder.addEdge(key, targetOf(node.id, HANDLES.out));
    }

    if (
      node.type === "limit" || node.type === "dedupe" || node.type === "splitout" || node.type === "sort" ||
      node.type === "renamekeys" || node.type === "html" || node.type === "markdown" || node.type === "xml" ||
      node.type === "crypto" || node.type === "tofile" || node.type === "fromfile" ||
      node.type === "compression" || node.type === "editimage"
    ) {
      const key = `logic__${node.id}`;
      const factory =
        node.type === "limit" ? createLimitNode({ nodeId: node.id, data: node.data })
        : node.type === "dedupe" ? createDedupeNode({ nodeId: node.id, data: node.data })
        : node.type === "splitout" ? createSplitoutNode({ nodeId: node.id, data: node.data })
        : node.type === "sort" ? createSortNode({ nodeId: node.id, data: node.data })
        : node.type === "renamekeys" ? createRenamekeysNode({ nodeId: node.id, data: node.data })
        : node.type === "html" ? createHtmlNode({ nodeId: node.id, data: node.data })
        : node.type === "markdown" ? createMarkdownNode({ nodeId: node.id, data: node.data })
        : node.type === "xml" ? createXmlNode({ nodeId: node.id, data: node.data })
        : node.type === "crypto" ? createCryptoNode({ nodeId: node.id, data: node.data })
        : node.type === "tofile" ? createTofileNode({ nodeId: node.id, data: node.data })
        : node.type === "fromfile" ? createFromfileNode({ nodeId: node.id, data: node.data })
        : node.type === "compression" ? createCompressionNode({ nodeId: node.id, data: node.data })
        : createEditimageNode({ nodeId: node.id, data: node.data });
      builder.addNode(key, factory);
      builder.addEdge(key, targetOf(node.id, HANDLES.out));
    }

    if (node.type === "stop") {
      // A Stop block ends the run here; anything wired after it never runs.
      builder.addNode(`stop__${node.id}`, createStopNode({ nodeId: node.id, data: node.data }));
      builder.addEdge(`stop__${node.id}`, END);
    }

    if (node.type === "approval") {
      // First segment: reaching the approval step ends the stream here; the
      // run's continuation is compiled again at decision time (ctx.resume).
      builder.addNode(`approval__${node.id}`, createApprovalNode({ nodeId: node.id, data: node.data }));
      builder.addEdge(`approval__${node.id}`, END);
    }

    if (node.type === "gmail") {
      const key = `gmail__${node.id}`;
      builder.addNode(key, createGmailNode({ nodeId: node.id, data: node.data, ctx }));
      const sendOp = node.data.operation === "send" || node.data.operation === "reply";
      if (sendOp) {
        // First segment: the node parks for approval, so the segment ends
        // here. On the approved resume the same node runs again (this
        // time it sends) and continues down its Approved output.
        const resumed = ctx.resume?.nodeId === node.id && ctx.resume.handle === HANDLES.approved;
        builder.addEdge(key, resumed ? targetOf(node.id, HANDLES.approved) : END);
      } else {
        builder.addEdge(key, targetOf(node.id, HANDLES.out));
      }
    }

    if (node.type === "datatable") {
      const key = `logic__${node.id}`;
      builder.addNode(key, createDatatableNode({ nodeId: node.id, data: node.data, ctx }));
      builder.addEdge(key, targetOf(node.id, HANDLES.out));
    }

    if (node.type === "googlesheets") {
      const key = `logic__${node.id}`;
      builder.addNode(key, createGoogleSheetsNode({ nodeId: node.id, data: node.data, ctx }));
      builder.addEdge(key, targetOf(node.id, HANDLES.out));
    }

    if (node.type === "evaluation") {
      if (node.data.operation === "checkevaluating") {
        const key = `branch__${node.id}`;
        builder.addNode(key, createEvaluationNode({ nodeId: node.id, data: node.data }));
        builder.addConditionalEdges(
          key,
          (state: RunStateType) => state.branchChoice[node.id] ?? HANDLES.normalBranch,
          {
            [HANDLES.evaluationBranch]: targetOf(node.id, HANDLES.evaluationBranch),
            [HANDLES.normalBranch]: targetOf(node.id, HANDLES.normalBranch),
          },
        );
      } else {
        const key = `logic__${node.id}`;
        builder.addNode(key, createEvaluationNode({ nodeId: node.id, data: node.data }));
        builder.addEdge(key, targetOf(node.id, HANDLES.out));
      }
    }
  }

  // A resumed run enters at the approval step's chosen output; the steps
  // before it already ran in the first segment and are skipped. Exception:
  // an approved Gmail send re-enters the Gmail node itself (it does the
  // sending on this pass).
  builder.addEdge(
    START,
    resumeGmailApproved
      ? keyFor(ctx.resume!.nodeId)
      : ctx.resume
        ? targetOf(ctx.resume.nodeId, ctx.resume.handle)
        : targetOf(start.id, HANDLES.out),
  );
  return builder.compile();
}
