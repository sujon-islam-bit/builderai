"use client";

import "@xyflow/react/dist/style.css";

import {
  addEdge,
  Background,
  BackgroundVariant,
  type Connection,
  type IsValidConnection,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  ExternalLinkIcon,
  Loader2Icon,
  MaximizeIcon,
  MessageSquareIcon,
  MousePointerClickIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  SquareIcon,
  StickyNoteIcon,
  Wand2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import { ChatPanel } from "@/components/chat/chat-panel";
import { useAgentChat } from "@/components/chat/use-agent-chat";
import { actionErrorMessage } from "@/components/dashboard/action-errors";
import { RenameAgentDialog } from "@/components/dashboard/rename-agent-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { duplicateAgent, fetchGraphFromUrl, saveAgentGraph, setAgentArchived, setAgentFavorite, setAgentPublished } from "@/lib/actions/agents";
import { getLatestRunForAgent, type LatestRunInfo } from "@/lib/actions/runs";
import { createNode } from "@/lib/agents/defaults";
import { type AgentGraph, type GraphSettings, HANDLES, parseAgentGraph } from "@/lib/agents/schema";
import { type GraphIssue, validateGraph } from "@/lib/agents/validate";
import { useMinWidth } from "@/lib/use-min-width";
import { cn } from "@/lib/utils";
import type { RunEvent } from "@/lib/runtime/events";
import { BuilderContext, type NodeRunStatus } from "./builder-context";
import { BuilderTopbar } from "./builder-topbar";
import { ConfigPanel } from "./config-panel";
import { clampGraphToolSettings, clampToolData } from "./config/tool-settings";
import {
  checkGraphShape,
  DND_MIME,
  findFreePosition,
  type FlowEdge,
  type FlowNode,
  flowToGraph,
  graphToFlow,
  newNodeId,
  type PaletteItem,
} from "./flow-types";
import { NodePalette } from "./node-palette";
import { NodeSettingsModal } from "./node-settings-modal";
import { nodeTypes } from "./nodes/flow-nodes";
import { setUnsavedChanges } from "./unsaved-changes";
import { WorkflowRunDialog } from "./workflow-run-dialog";

interface AgentBuilderProps {
  agent: { id: string; name: string; description: string; favorite: boolean; published: boolean };
  initialGraph: AgentGraph;
  spaceName?: string;
  spaceHref?: string;
}

/** For useSyncExternalStore: a "store" that never changes, used only to tell hydration
   apart from later renders. */
const subscribeNever = () => () => {};

export function AgentBuilder(props: AgentBuilderProps) {
  return (
    <ReactFlowProvider>
      <BuilderInner {...props} />
    </ReactFlowProvider>
  );
}

function BuilderInner({ agent, initialGraph, spaceName, spaceHref }: AgentBuilderProps) {
  const initial = useMemo(() => graphToFlow(initialGraph), [initialGraph]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges);
  const [settings, setSettings] = useState<GraphSettings>(initialGraph.settings);
  const [meta, setMeta] = useState({ name: agent.name, description: agent.description });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [chatWidth, setChatWidth] = useState(400);
  const chatDrag = useRef<{ x: number; width: number } | null>(null);
  const wide = useMinWidth(1024);
  const [pane, setPane] = useState<"chat" | "flow">("flow");
  const [renameOpen, setRenameOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [workflowRunOpen, setWorkflowRunOpen] = useState(false);
  const [importUrlOpen, setImportUrlOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importUrlError, setImportUrlError] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [favorite, setFavorite] = useState(agent.favorite);
  const [published, setPublished] = useState(agent.published);
  const [settingsNodeId, setSettingsNodeId] = useState<string | null>(null);
  const [latestRun, setLatestRun] = useState<LatestRunInfo | null>(null);
  const router = useRouter();
  const [nodeStatus, setNodeStatus] = useState<Record<string, NodeRunStatus>>({});
  const [traversed, setTraversed] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView, zoomIn, zoomOut } = useReactFlow();
  const { resolvedTheme } = useTheme();
  // The theme is unknown during SSR. Leave React Flow's color mode unset until
  // hydration is done (the server snapshot is `false`) so the class names match.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const flowColor = hydrated && (resolvedTheme === "dark" || resolvedTheme === "light") ?
    resolvedTheme : undefined;

  // Fit the graph once every node has been measured (node sizes are only known after the
  // first paint).
  const nodesInitialized = useNodesInitialized();
  const didInitialFit = useRef(false);
  useEffect(() => {
    if (!nodesInitialized || didInitialFit.current) return;
    didInitialFit.current = true;
    requestAnimationFrame(() => fitView({ padding: 0.15, maxZoom: 1 }));
  }, [nodesInitialized, fitView]);

  /* ── Derived graph state ────────────────────────────── */
  const graph = useMemo(() => flowToGraph(nodes, edges, settings), [nodes, edges, settings]);
  const graphJson = useMemo(() => JSON.stringify(graph), [graph]);
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify(flowToGraph(initial.nodes, initial.edges, initialGraph.settings)),
  );
  const dirty = graphJson !== savedJson;
  const issues = useMemo(() => validateGraph(graph), [graph]);
  const issuesByNode = useMemo(() => {
    const map: Record<string, GraphIssue[]> = {};
    for (const issue of issues) if (issue.nodeId) (map[issue.nodeId] ??= []).push(issue);
    return map;
  }, [issues]);
  const blockingError = issues.find((i) => i.level === "error")?.message ?? null;
  const selected = nodes.find((n) => n.id === selectedId) ?? null;
  const startNode = nodes.find((n) => n.type === "start");

  // Refs give stable callbacks access to the latest state.
  const graphRef = useRef(graph);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  useEffect(() => {
    graphRef.current = graph;
    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [graph, nodes, edges]);

  /* — Live run highlighting on the canvas — */

  const runCursor = useRef<{ lastNode: string | null; toolCalls: Map<string, string> }>({
    lastNode: null,
    toolCalls: new Map(),
  });

  const statusRef = useRef<Record<string, NodeRunStatus>>({});
  const traversedRef = useRef<Set<string>>(new Set());

  /** Turn streamed RunEvents into node glows and animated edges. */
  const onRunEvents = useCallback((events: RunEvent[]) => {
    const cursor = runCursor.current;
    const findEdge = (source: string, target: string, handle?: string) =>
      edgesRef.current.find(
        (e) => e.source === source && e.target === target && (handle === undefined || e.sourceHandle === handle),
      )?.id;

    let status = { ...statusRef.current };
    let path = traversedRef.current;
    const markEdge = (edgeId: string | undefined) => {
      if (!edgeId || path.has(edgeId)) return;
      if (path === traversedRef.current) path = new Set(path);
      path.add(edgeId);
    };

    for (const event of events) {
      switch (event.type) {
        case "run_start":
          status = {};
          path = new Set();
          cursor.lastNode = nodesRef.current.find((n) => n.type === "start")?.id ?? null;
          cursor.toolCalls.clear();
          break;
        case "node_start":
          status[event.nodeId] = "running";
          if (cursor.lastNode && cursor.lastNode !== event.nodeId) {
            markEdge(findEdge(cursor.lastNode, event.nodeId));
            if (status[cursor.lastNode] === "running") status[cursor.lastNode] = "done";
          }
          cursor.lastNode = event.nodeId;
          break;
        case "node_end":
          status[event.nodeId] = "done";
          break;
        case "tool_start": {
          if (event.toolNodeId) {
            status[event.toolNodeId] = "running";
            cursor.toolCalls.set(event.callId, event.toolNodeId);
            markEdge(findEdge(event.agentNodeId, event.toolNodeId, HANDLES.tools));
          }
          break;
        }
        case "tool_end": {
          const toolNodeId = cursor.toolCalls.get(event.callId);
          if (toolNodeId) status[toolNodeId] = event.status === "success" ? "done" : "error";
          break;
        }
        case "error": {
          for (const id of Object.keys(status)) if (status[id] === "running") status[id] = "error";
          break;
        }
        case "stopped":
          // Stop isn't a failure, so running nodes go back to idle. A timeout marks them as failed.
          for (const id of Object.keys(status)) {
            if (status[id] !== "running") continue;
            if (event.reason === "timeout") status[id] = "error";
            else delete status[id];
          }
          break;
      }
    }

    statusRef.current = status;
    setNodeStatus(status);
    if (path !== traversedRef.current) {
      traversedRef.current = path;
      setTraversed(path);
    }
  }, []);

  // Test runs use the live canvas, with out-of-range tool numbers clamped like a save would.
  const getGraph = useCallback(() => clampGraphToolSettings(graphRef.current), []);
  const chat = useAgentChat({ agentId: agent.id, getGraph, onEvents: onRunEvents, source: "builder" });

  /* — Editing helpers — */
  const updateNodeData = useCallback(
    (nodeId: string, patch: Record<string, unknown>) => {
      setNodes((all) => all.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } as FlowNode : n)));
    },
    [setNodes],
  );
  const deleteNode = useCallback(
    (nodeId: string) => {
      setNodes((all) => all.filter((n) => n.id !== nodeId));
      setEdges((all) => all.filter((e) => e.source !== nodeId && e.target !== nodeId));
      setSelectedId((current) => (current === nodeId ? null : current));
    },
    [setNodes, setEdges],
  );
  const selectNode = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      setNodes((all) =>
        all.map((n) => {
          const selected = n.id === id;
          return n.selected === selected ? n : { ...n, selected };
        }),
      );
    },
    [setNodes],
  );
  const addNode = useCallback(
    (item: PaletteItem, position?: { x: number; y: number }) => {
      let at = position;
      if (!at) {
        const rect = canvasRef.current?.getBoundingClientRect();
        const center = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 400, y: 300 };
        at = screenToFlowPosition(center);
      }
      // Never drop a new node on top of an existing one: nudge it to the nearest free spot.
      at = findFreePosition(nodesRef.current, item.kind, at);
      const id = newNodeId(item.kind);
      const node = createNode(item.kind, id, at, item.toolId) as FlowNode;

      // Keep tool function names unique so the same tool can be attached twice.
      if (node.type === "tool") {
        const taken = new Set(nodesRef.current.flatMap((n) => (n.type === "tool" ? [n.data.name] : [])));
        let name = node.data.name;
        for (let i = 2; taken.has(name); i++) name = `${node.data.name}_${i}`;
        node.data = { ...node.data, name };
      }

      setNodes((all) => [...all.map((n) => (n.selected ? { ...n, selected: false } : n)), { ...node, selected: true }]);
      setSelectedId(id);
      setPanelOpen(true);
    },
    [screenToFlowPosition, setNodes],
  );

  /** Enforce the graph's wiring rules while the user drags a connection. */
  const isValidConnection: IsValidConnection<FlowEdge> = useCallback((connection) => {
    const source = nodesRef.current.find((n) => n.id === connection.source);
    const target = nodesRef.current.find((n) => n.id === connection.target);
    if (!source || !target || source.id === target.id) return false;
    if (source.type === "note" || target.type === "note") return false;
    if (source.type === "tool" || source.type === "stop" || target.type === "start" || source.type === "end") return false;
    const toTool = target.type === "tool";
    return connection.sourceHandle === HANDLES.tools ? toTool : !toTool;
  }, []);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((all) => {
        const handle = connection.sourceHandle ?? HANDLES.out;
        // Flow handles have a single next step: a new connection replaces the old one.
        const kept =
          handle === HANDLES.tools
            ? all
            : all.filter((e) => !(e.source === connection.source && (e.sourceHandle ?? HANDLES.out) === handle));
        return addEdge({ ...connection, id: `e-${connection.source}-${handle}-${connection.target}` }, kept);
      });
    },
    [setEdges],
  );

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData(DND_MIME);
      if (!raw) return;
      try {
        addNode(JSON.parse(raw) as PaletteItem, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
        // The drag started in the palette dialog; close it like a click-add does.
        setPaletteOpen(false);
      } catch {
        // ignore malformed drops
      }
    },
    [addNode, screenToFlowPosition],
  );

  /* ── Save ────────────────────────────── */
  const save = useCallback(() => {
    // Tool numbers typed out of range are clamped before saving, and the canvas shows the
    // saved values.
    const current = clampGraphToolSettings(graphRef.current);
    if (current !== graphRef.current) {
      setNodes((all) =>
        all.map((n) => {
          if (n.type !== "tool") return n;
          const data = clampToolData(n.data);
          return data === n.data ? n : { ...n, data };
        }),
      );
    }
    const shapeError = checkGraphShape(current);
    if (shapeError) {
      toast.error("Can't save", { description: shapeError });
      return;
    }

    const promise = saveAgentGraph(agent.id, current).then(
      (result) => {
        if (!result.ok) throw new Error(result.error);
        setSavedJson(JSON.stringify(current));
      },
      // The call itself failed (network, server error, redeploy): give the toast a readable
      // message.
      (error: unknown) => {
        throw new Error(actionErrorMessage(error));
      },
    );
    // toast.promise reports the outcome; saving only drives the "Saving…" state.
    // (Not useTransition: it rethrows a rejected action during render, which would swap
    // the builder for the error screen and lose the canvas. It would also keep showing
    // "Saving…" until the router refresh from revalidatePath finished.)
    setSaving(true);
    void promise.catch(() => undefined).finally(() => setSaving(false));
    toast.promise(promise, {
      loading: "Saving agent",
      description: "Writing the canvas to your account.",
      success: {
        message: "Agent saved",
        description: `${meta.name} is up to date.`,
      },
      error: (error: Error) => ({
        message: "Could not save",
        description: error.message || "Try again in a moment.",
      }),
    });
  }, [agent.id, meta.name, setNodes]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  /* ── Editor header actions (n8n structure) ───────────── */
  const publish = useCallback(() => {
    if (dirty) save();
    void setAgentPublished(agent.id, true).then((result) => {
      if (result.ok) {
        setPublished(true);
        toast.success("Workflow published", { description: "Scheduled automations can now fire for it." });
      } else {
        toast.error("Could not publish", { description: result.error });
      }
    });
  }, [agent.id, dirty, save]);

  const unpublish = useCallback(() => {
    void setAgentPublished(agent.id, false).then((result) => {
      if (result.ok) {
        setPublished(false);
        toast.success("Workflow unpublished", { description: "Automations will pause at their next run." });
      } else {
        toast.error("Could not unpublish", { description: result.error });
      }
    });
  }, [agent.id]);

  const toggleFavorite = useCallback(() => {
    const next = !favorite;
    setFavorite(next);
    void setAgentFavorite(agent.id, next).then((result) => {
      if (!result.ok) {
        setFavorite(!next);
        toast.error("Could not update favorite", { description: result.error });
      }
    });
  }, [agent.id, favorite]);

  const archive = useCallback(() => {
    void setAgentArchived(agent.id, true).then((result) => {
      if (result.ok) router.push("/personal");
      else toast.error("Could not archive", { description: result.error });
    });
  }, [agent.id, router]);

  const duplicate = useCallback(() => {
    void duplicateAgent(agent.id).then((result) => {
      if (result.ok) router.push(`/agents/${result.data.id}`);
      else toast.error("Could not duplicate", { description: result.error });
    });
  }, [agent.id, router]);

  const exportGraph = useCallback(() => {
    const blob = new Blob([JSON.stringify(graphRef.current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${meta.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "workflow"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [meta.name]);

  const applyImportedGraph = useCallback(
    (parsed: AgentGraph) => {
      const flow = graphToFlow(parsed);
      setNodes(flow.nodes);
      setEdges(flow.edges);
      setSettings(parsed.settings);
      toast.success("Workflow imported", {
        description: "Review it on the canvas, then save — the old canvas stays in Version history.",
      });
    },
    [setNodes, setEdges],
  );

  const importGraph = useCallback(
    (file: File) => {
      void file.text().then((text) => {
        try {
          const parsed = parseAgentGraph(JSON.parse(text));
          if (!parsed) throw new Error("invalid");
          applyImportedGraph(parsed);
        } catch {
          toast.error("Could not import", { description: "That file is not a workflow JSON." });
        }
      });
    },
    [applyImportedGraph],
  );

  const importFromUrl = useCallback(() => {
    setImportBusy(true);
    setImportUrlError(null);
    void fetchGraphFromUrl(importUrl).then((result) => {
      setImportBusy(false);
      if (!result.ok) {
        setImportUrlError(result.error);
        return;
      }
      setImportUrlOpen(false);
      setImportUrl("");
      applyImportedGraph(result.data);
    });
  }, [importUrl, applyImportedGraph]);

  /** Add a sticky note at the canvas centre (n8n's right-toolbar note button). */
  const addStickyNote = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 400, y: 300 };
    const at = screenToFlowPosition(center);
    const cascade = (nodesRef.current.filter((n) => n.type === "note").length % 5) * 28;
    const node = {
      id: `note_${Math.random().toString(36).slice(2, 8)}`,
      type: "note",
      position: { x: Math.round(at.x - 130 + cascade), y: Math.round(at.y - 80 + cascade) },
      width: 260,
      height: 160,
      selected: true,
      data: { text: "## I'm a note\n\nDouble click to edit me.", color: "yellow" },
    } as FlowNode;
    setNodes((all) => [...all.map((n) => (n.selected ? { ...n, selected: false } : n)), node]);
    setSelectedId(node.id);
  }, [screenToFlowPosition, setNodes]);

  const duplicateNode = useCallback(
    (nodeId: string) => {
      const source = nodesRef.current.find((n) => n.id === nodeId);
      if (!source) return;
      if (source.type === "start") {
        toast.error("The Start node can't be duplicated");
        return;
      }
      if (source.type === "note") {
        const copy = {
          ...source,
          id: `note_${Math.random().toString(36).slice(2, 8)}`,
          position: { x: source.position.x + 32, y: source.position.y + 32 },
          selected: true,
          data: structuredClone(source.data),
        } as FlowNode;
        setNodes((all) => [...all.map((n) => (n.selected ? { ...n, selected: false } : n)), copy]);
        setSelectedId(copy.id);
        return;
      }
      const copy = {
        ...source,
        id: newNodeId(source.type),
        position: { x: source.position.x + 56, y: source.position.y + 56 },
        selected: true,
        data: structuredClone(source.data),
      } as FlowNode;
      if (copy.type === "tool") {
        const taken = new Set(nodesRef.current.flatMap((n) => (n.type === "tool" ? [n.data.name] : [])));
        let name = copy.data.name;
        for (let i = 2; taken.has(name); i++) name = `${copy.data.name}_${i}`;
        copy.data = { ...copy.data, name };
      }
      setNodes((all) => [...all.map((n) => (n.selected ? { ...n, selected: false } : n)), copy]);
      setSelectedId(copy.id);
    },
    [setNodes],
  );

  /** Tidy Up: lay the graph out in BFS columns, tools under their agent. */
  const tidyLayout = useCallback(() => {
    const all = nodesRef.current;
    const eds = edgesRef.current;
    const start = all.find((n) => n.type === "start") ?? all[0];
    if (!start) return;
    const depth = new Map<string, number>([[start.id, 0]]);
    const queue = [start.id];
    while (queue.length) {
      const id = queue.shift()!;
      for (const e of eds.filter((e) => e.source === id && e.sourceHandle !== HANDLES.tools)) {
        if (!depth.has(e.target)) {
          depth.set(e.target, (depth.get(id) ?? 0) + 1);
          queue.push(e.target);
        }
      }
    }
    let maxDepth = 0;
    for (const d of depth.values()) maxDepth = Math.max(maxDepth, d);
    let orphan = maxDepth + 1;
    for (const n of all) if (!depth.has(n.id) && n.type !== "tool") depth.set(n.id, orphan++);
    const rows = new Map<number, number>();
    const positions = new Map<string, { x: number; y: number }>();
    for (const n of all) {
      if (n.type === "tool") continue;
      const d = depth.get(n.id) ?? 0;
      const row = rows.get(d) ?? 0;
      rows.set(d, row + 1);
      positions.set(n.id, { x: 40 + d * 320, y: 60 + row * 220 });
    }
    for (const n of all) {
      if (n.type !== "tool") continue;
      const edge = eds.find((e) => e.target === n.id && e.sourceHandle === HANDLES.tools);
      const base = edge ? positions.get(edge.source) : undefined;
      const siblings = all.filter(
        (t) => t.type === "tool" && eds.some((e) => e.target === t.id && e.source === edge?.source),
      );
      const idx = Math.max(0, siblings.findIndex((t) => t.id === n.id));
      positions.set(n.id, base ? { x: base.x, y: base.y + 210 + idx * 190 } : { x: 40, y: 60 });
    }
    setNodes((current) => current.map((n) => (positions.get(n.id) ? { ...n, position: positions.get(n.id)! } : n)));
    requestAnimationFrame(() => fitView({ padding: 0.15, maxZoom: 1, duration: 300 }));
  }, [fitView, setNodes]);

  // The node settings modal's OUTPUT pane reads the latest run; refresh it
  // whenever a test-chat run finishes.
  const chatRunning = chat.isRunning;
  useEffect(() => {
    if (chatRunning) return;
    let cancelled = false;
    void getLatestRunForAgent(agent.id).then((info) => {
      if (!cancelled) setLatestRun(info);
    });
    return () => {
      cancelled = true;
    };
  }, [agent.id, chatRunning]);

  // Reload / close tab: the browser's own "Leave site?" prompt.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // In-app links (back arrow, sidebar) read this flag before navigating. The cleanup
  // also runs when Next.js hides the builder after the user chose to leave.
  useEffect(() => {
    setUnsavedChanges(dirty);
    return () => setUnsavedChanges(false);
  }, [dirty]);

  /* ── Rendering helpers ────────────────────────────── */
  const renderedEdges = useMemo(
    () => edges.map((edge) => {
      const source = nodes.find((n) => n.id === edge.source);
      const isTool = edge.sourceHandle === HANDLES.tools;
      const active = traversed.has(edge.id);
      let label: string | undefined;
      if (source?.type === "router") {
        label =
          edge.sourceHandle === HANDLES.defaultRoute
            ? "Default"
            : source.data.routes.find((r) => r.id === edge.sourceHandle)?.label;
      } else if (source?.type === "if") {
        label = edge.sourceHandle === HANDLES.trueBranch ? "True" : edge.sourceHandle === HANDLES.falseBranch ? "False" : undefined;
      } else if (source?.type === "switch") {
        label =
          edge.sourceHandle === HANDLES.defaultRoute
            ? "Default"
            : source.data.cases.find((c) => c.id === edge.sourceHandle)?.label;
      } else if (source?.type === "loop") {
        label = edge.sourceHandle === HANDLES.loopBody ? "Loop" : edge.sourceHandle === HANDLES.loopDone ? "Done" : undefined;
      } else if (source?.type === "approval" || (source?.type === "gmail" && (source.data.operation === "send" || source.data.operation === "reply"))) {
        label = edge.sourceHandle === HANDLES.approved ? "Approved" : edge.sourceHandle === HANDLES.rejected ? "Rejected" : undefined;
      }
      return {
        ...edge,
        animated: active,
        label,
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        labelStyle: { fontSize: 11, fontWeight: 500, fill: "var(--foreground)" },
        labelBgStyle: { fill: "var(--card)", stroke: "var(--border)" },
        style: {
          ...(isTool ? { strokeDasharray: "6 4" } : {}),
          ...(active ? { stroke: "var(--brand)", strokeWidth: 2.25 } : { strokeWidth: 1.75 }),
        },
      };
    }),
    [edges, nodes, traversed],
  );

  const toolIdForName = useCallback(
    (name: string, nodeId: string | null) => {
      const byId = nodeId ? nodes.find((n) => n.id === nodeId) : undefined;
      if (byId?.type === "tool") return byId.data.toolId;
      const byName = nodes.find((n) => n.type === "tool" && n.data.name === name);
      return byName?.type === "tool" ? byName.data.toolId : name;
    },
    [nodes],
  );

  const contextValue = useMemo(
    () => ({
      nodeStatus,
      issuesByNode,
      onDuplicateNode: duplicateNode,
      onDeleteNode: deleteNode,
      onUpdateNodeData: updateNodeData,
    }),
    [nodeStatus, issuesByNode, duplicateNode, deleteNode, updateNodeData],
  );
  const settingsNode = settingsNodeId ? (nodes.find((n) => n.id === settingsNodeId) ?? null) : null;

  return (
    <BuilderContext value={contextValue}>
      <div className="flex h-full min-h-0 flex-col bg-background dark:bg-[#121212]">
        {!wide && (
          <div className="flex shrink-0 gap-1 border-b p-2">
            <button type="button" onClick={() => setPane("chat")} className={cn("h-8 flex-1 rounded-md text-sm", pane === "chat" ? "bg-muted font-medium" : "text-muted-foreground")}>
              Chat
            </button>
            <button type="button" onClick={() => setPane("flow")} className={cn("h-8 flex-1 rounded-md text-sm", pane === "flow" ? "bg-muted font-medium" : "text-muted-foreground")}>
              Flow
            </button>
          </div>
        )}
        <BuilderTopbar
          agentId={agent.id}
          name={meta.name}
          spaceName={spaceName}
          spaceHref={spaceHref}
          favorite={favorite}
          published={published}
          dirty={dirty}
          saving={saving}
          issues={issues}
          onRename={() => setRenameOpen(true)}
          onSave={save}
          onShowIssues={() => {
            selectNode(null);
            setPanelOpen(true);
          }}
          onExport={exportGraph}
          onImport={importGraph}
          onImportUrl={() => { setImportUrlError(null); setImportUrlOpen(true); }}
          onDuplicate={duplicate}
          onToggleFavorite={toggleFavorite}
          onPublish={publish}
          onUnpublish={unpublish}
          onArchive={archive}
          onOpenSettings={() => {
            selectNode(null);
            setPanelOpen(true);
          }}
        />
        <div className="flex min-h-0 flex-1">
          {(wide ? chatOpen : true) && (
          <section
            style={wide ? { width: chatWidth } : undefined}
            className={cn(
              "relative flex min-h-0 flex-col bg-background dark:bg-[#121212]",
              wide ? "shrink-0 border-r" : pane === "chat" ? "w-full" : "hidden",
            )}
          >
            {wide && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize chat"
                aria-valuenow={chatWidth}
                className="absolute top-0 -right-1 z-20 h-full w-2 cursor-col-resize hover:bg-brand/50"
                onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
                  chatDrag.current = { x: event.clientX, width: chatWidth };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
                  const drag = chatDrag.current;
                  if (!drag) return;
                  const next = drag.width + event.clientX - drag.x;
                  setChatWidth(Math.min(720, Math.max(280, next)));
                }}
                onPointerUp={() => {
                  chatDrag.current = null;
                }}
              />
            )}
            <ChatPanel
              plain
              title={meta.name}
              agentId={agent.id}
              chat={chat}
              welcomeMessage={startNode?.type === "start" ? startNode.data.welcomeMessage : ""}
              blockingError={blockingError}
              toolIdForName={toolIdForName}
            />
          </section>
          )}
          <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", !wide && pane !== "flow" && "hidden")}>
            <div className="relative flex min-h-0 flex-1">
              <div ref={canvasRef} className="relative min-w-0 flex-1 bg-[#f5f5f5] dark:bg-[#121212]" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
                <NodePalette open={paletteOpen} onOpenChange={setPaletteOpen} onAdd={(item) => addNode(item)} />
                <ReactFlow<FlowNode, FlowEdge>
                  nodes={nodes}
                  edges={renderedEdges}
                  nodeTypes={nodeTypes}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onConnect={onConnect}
                  isValidConnection={isValidConnection}
                  onNodeClick={(_, node) => selectNode(node.id)}
                  onNodeDoubleClick={(_, node) => { if (node.type !== "note") setSettingsNodeId(node.id); }}
                  onPaneClick={() => setSelectedId(null)}
                  onNodesDelete={(deleted) => {
                    if (deleted.some((n) => n.id === selectedId)) setSelectedId(null);
                  }}
                  deleteKeyCode={["Backspace", "Delete"]}
                  forceColorMode={flowColor}
                  minZoom={0.2}
                  maxZoom={2}
                  snapToGrid
                  snapGrid={[10, 10]}
                >
                  <Background variant={BackgroundVariant.Dots} gap={28} size={1.1} />
                  {chat.isRunning && (
                    <Panel position="top-center">
                      <div className="flex items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-3 text-xs shadow-md">
                        <Loader2Icon className="size-3.5 animate-spin text-brand" /> Running agent…
                        <Button size="xs" variant="secondary" onClick={chat.stop}>
                          <SquareIcon className="fill-current" /> Stop
                        </Button>
                      </div>
                    </Panel>
                  )}
                </ReactFlow>

                {nodes.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="flex flex-col items-center text-center text-sm text-muted-foreground">
                      <MousePointerClickIcon className="size-6" />
                      <p className="mt-2 font-medium text-foreground">Empty canvas</p>
                      <p>Use the + button on the right to add your first step.</p>
                    </div>
                  </div>
                )}

                {/* Right-edge toolbar (n8n-style) */}
                <div className="absolute top-3 right-3 z-10 flex flex-col gap-0.5 rounded-full border bg-card p-1 shadow-md">
                  <button type="button" onClick={() => setPaletteOpen(true)} title="Add nodes" aria-label="Add nodes" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <PlusIcon className="size-5" />
                  </button>
                  <button type="button" onClick={() => setPaletteOpen(true)} title="Search nodes" aria-label="Search nodes" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <SearchIcon className="size-5" />
                  </button>
                  <button type="button" onClick={addStickyNote} title="Add sticky note" aria-label="Add sticky note" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <StickyNoteIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanelOpen((open) => !open)}
                    title="Toggle side panel"
                    aria-label="Toggle side panel"
                    className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {panelOpen ? <PanelRightCloseIcon className="size-5" /> : <PanelRightOpenIcon className="size-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => (wide ? setChatOpen((open) => !open) : setPane("chat"))}
                    title="Test chat"
                    aria-label="Test chat"
                    className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <MessageSquareIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/build/workflow/${agent.id}`)}
                    title="Open in Assistant"
                    aria-label="Open in Assistant"
                    className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <SparklesIcon className="size-5" />
                  </button>
                </div>

                {/* Bottom-left zoom pill */}
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-0.5 rounded-full border bg-card p-1 shadow-md">
                  <button type="button" onClick={() => fitView({ padding: 0.2, duration: 300 })} title="Zoom to Fit" aria-label="Zoom to Fit" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <MaximizeIcon className="size-4" />
                  </button>
                  <button type="button" onClick={() => void zoomIn({ duration: 200 })} title="Zoom In" aria-label="Zoom In" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ZoomInIcon className="size-4" />
                  </button>
                  <button type="button" onClick={() => void zoomOut({ duration: 200 })} title="Zoom Out" aria-label="Zoom Out" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ZoomOutIcon className="size-4" />
                  </button>
                  <button type="button" onClick={tidyLayout} title="Tidy Up" aria-label="Tidy Up" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <Wand2Icon className="size-4" />
                  </button>
                </div>

                {/* Bottom-centre Execute pill */}
                <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center">
                  <button
                    type="button"
                    onClick={() => setWorkflowRunOpen(true)}
                    className="flex h-10 items-center gap-2 rounded-l-full bg-neutral-900 pr-3 pl-4 text-sm font-medium text-white shadow-md hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                  >
                    <PlayIcon className="size-4" /> Execute
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Execute options"
                        className="flex h-10 items-center rounded-r-full border-l border-white/20 bg-neutral-900 px-1.5 text-white shadow-md hover:bg-neutral-800 dark:border-neutral-900/10 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                      >
                        <span className="text-xs">⌄</span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center" className="w-56">
                      <DropdownMenuItem onClick={() => setWorkflowRunOpen(true)}>Execute workflow</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => (wide ? setChatOpen(true) : setPane("chat"))}>Execute from chat</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <aside
                data-state={panelOpen ? "open" : "closed"}
                className={cn(
                  "flex h-full shrink-0 flex-col overflow-hidden border-l bg-background transition-[width,border-color] duration-300 ease-out motion-reduce:transition-none",
                  !wide && panelOpen && "absolute inset-y-0 right-0 z-20 w-[min(100%,360px)] shadow-xl",
                  wide && (panelOpen ? "w-[min(100%,360px)]" : "w-0 border-transparent"),
                  !wide && !panelOpen && "w-0 border-transparent",
                )}
              >
                <ScrollArea className="h-full w-[min(100%,360px)]">
                  <div className="p-4">
                    <ConfigPanel
                      agentId={agent.id}
                      selected={selected?.type === "note" ? null : selected}
                      nodes={nodes}
                      edges={edges}
                      issues={issues}
                      settings={settings}
                      agentName={meta.name}
                      agentDescription={meta.description}
                      onUpdateData={updateNodeData}
                      onDeleteNode={deleteNode}
                      onRemoveEdges={(predicate) => setEdges((all) => all.filter((e) => !predicate(e)))}
                      onSelectNode={selectNode}
                      onSettingsChange={setSettings}
                      onRename={() => setRenameOpen(true)}
                    />
                  </div>
                </ScrollArea>
              </aside>
            </div>
            <div className="flex h-9 shrink-0 items-center border-t bg-background px-3 text-[13px]">
              <Link href={`/executions?agent=${agent.id}`} className="font-medium hover:underline">
                Logs
              </Link>
              <a
                href={`/executions?agent=${agent.id}`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto text-muted-foreground hover:text-foreground"
                aria-label="Open logs in a new tab"
              >
                <ExternalLinkIcon className="size-4" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {settingsNode && (
        <NodeSettingsModal
          node={settingsNode}
          nodes={nodes}
          edges={edges}
          latestRun={latestRun}
          configPanel={
            <ConfigPanel
              bare
              agentId={agent.id}
              selected={settingsNode?.type === "note" ? null : settingsNode}
              nodes={nodes}
              edges={edges}
              issues={issues}
              settings={settings}
              agentName={meta.name}
              agentDescription={meta.description}
              onUpdateData={updateNodeData}
              onDeleteNode={(id) => {
                deleteNode(id);
                setSettingsNodeId(null);
              }}
              onRemoveEdges={(predicate) => setEdges((all) => all.filter((e) => !predicate(e)))}
              onSelectNode={selectNode}
              onSettingsChange={setSettings}
              onRename={() => setRenameOpen(true)}
            />
          }
          onClose={() => setSettingsNodeId(null)}
          onUpdateData={updateNodeData}
          onExecuteStep={() => {
            setSettingsNodeId(null);
            setWorkflowRunOpen(true);
          }}
        />
      )}

      <Dialog open={importUrlOpen} onOpenChange={setImportUrlOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import from URL</DialogTitle>
            <DialogDescription>
              Paste a link to a workflow JSON. It replaces this canvas — and when you save, the old canvas stays in
              Version history, so you can undo it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              value={importUrl}
              onChange={(event) => setImportUrl(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && importUrl.trim() && !importBusy) importFromUrl(); }}
              placeholder="https://example.com/workflow.json"
              aria-label="Workflow JSON link"
            />
            {importUrlError && <p className="text-sm text-destructive">{importUrlError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportUrlOpen(false)}>
              Cancel
            </Button>
            <Button onClick={importFromUrl} disabled={importBusy || !importUrl.trim()}>
              {importBusy ? "Fetching…" : "Import"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RenameAgentDialog
        agent={{ id: agent.id, ...meta }}
        open={renameOpen}
        onOpenChange={setRenameOpen}
        onRenamed={(values) => setMeta(values)}
      />
      <WorkflowRunDialog
        open={workflowRunOpen}
        onOpenChange={setWorkflowRunOpen}
        agentId={agent.id}
        getGraph={getGraph}
        blockingError={blockingError}
        onEvents={onRunEvents}
      />
    </BuilderContext>
  );
}
