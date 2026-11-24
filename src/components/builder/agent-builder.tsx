"use client";

import "@xyflow/react/dist/style.css";

import {
  addEdge,
  Background,
  BackgroundVariant,
  type Connection,
  Controls,
  type IsValidConnection,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { MousePointerClickIcon } from "lucide-react";
import { useTheme } from "next-themes";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import { actionErrorMessage } from "@/components/dashboard/action-errors";
import { RenameAgentDialog } from "@/components/dashboard/rename-agent-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { saveAgentGraph } from "@/lib/actions/agents";
import { createNode } from "@/lib/agents/defaults";
import { type AgentGraph, type GraphSettings, HANDLES } from "@/lib/agents/schema";
import { type GraphIssue, validateGraph } from "@/lib/agents/validate";
import { useMinWidth } from "@/lib/use-min-width";
import { cn } from "@/lib/utils";
import { BuilderContext } from "./builder-context";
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
import { nodeTypes } from "./nodes/flow-nodes";
import { setUnsavedChanges } from "./unsaved-changes";

interface AgentBuilderProps {
  agent: { id: string; name: string; description: string };
  initialGraph: AgentGraph;
}

const MINIMAP_COLORS: Record<string, string> = {
  start: "#10b981",
  agent: "#8b5cf6",
  tool: "#f59e0b",
  router: "#0ea5e9",
  end: "#f43f5e",
};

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

function BuilderInner({ agent, initialGraph }: AgentBuilderProps) {
  const initial = useMemo(() => graphToFlow(initialGraph), [initialGraph]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges);
  const [settings, setSettings] = useState<GraphSettings>(initialGraph.settings);
  const [meta, setMeta] = useState({ name: agent.name, description: agent.description });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const wide = useMinWidth(1024);
  const [renameOpen, setRenameOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();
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
  const selected = nodes.find((n) => n.id === selectedId) ?? null;

  // Refs give stable callbacks access to the latest state.
  const graphRef = useRef(graph);
  const nodesRef = useRef(nodes);
  useEffect(() => {
    graphRef.current = graph;
    nodesRef.current = nodes;
  }, [graph, nodes]);

  /* ── Editing helpers ────────────────────────────── */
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
    if (source.type === "tool" || target.type === "start" || source.type === "end") return false;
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
      let label: string | undefined;
      if (source?.type === "router") {
        label =
          edge.sourceHandle === HANDLES.defaultRoute
            ? "Default"
            : source.data.routes.find((r) => r.id === edge.sourceHandle)?.label;
      }
      return {
        ...edge,
        label,
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        labelStyle: { fontSize: 11, fontWeight: 500, fill: "var(--foreground)" },
        labelBgStyle: { fill: "var(--card)", stroke: "var(--border)" },
        style: {
          ...(isTool ? { strokeDasharray: "6 4" } : {}),
          strokeWidth: 1.75,
        },
      };
    }),
    [edges, nodes],
  );

  const contextValue = useMemo(() => ({ nodeStatus: {}, issuesByNode }), [issuesByNode]);

  return (
    <BuilderContext value={contextValue}>
      <div className="flex h-full min-h-0 flex-col bg-background dark:bg-[#121212]">
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <BuilderTopbar
              agentId={agent.id}
              name={meta.name}
              dirty={dirty}
              saving={saving}
              issues={issues}
              panelOpen={panelOpen}
              onRename={() => setRenameOpen(true)}
              onSave={save}
              onFitView={() => fitView({ padding: 0.2, duration: 300 })}
              onShowIssues={() => {
                selectNode(null);
                setPanelOpen(true);
              }}
              onTogglePanel={() => setPanelOpen((open) => !open)}
            />
            <div className="relative flex min-h-0 flex-1">
              <div ref={canvasRef} className="relative min-w-0 flex-1" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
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
                  <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} />
                  <Controls position="bottom-left" showInteractive={false} />
                  <MiniMap
                    position="bottom-right"
                    pannable
                    zoomable
                    nodeColor={(n) => MINIMAP_COLORS[n.type ?? ""] ?? "#888"}
                    nodeBorderRadius={8}
                    className="hidden! rounded-lg border sm:block!"
                  />
                </ReactFlow>

                {nodes.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="flex flex-col items-center text-center text-sm text-muted-foreground">
                      <MousePointerClickIcon className="size-6" />
                      <p className="mt-2 font-medium text-foreground">Empty canvas</p>
                      <p>Drag a Start node and an Agent from the left to begin.</p>
                    </div>
                  </div>
                )}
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
                      selected={selected}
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
          </div>
        </div>
      </div>

      <RenameAgentDialog
        agent={{ id: agent.id, ...meta }}
        open={renameOpen}
        onOpenChange={setRenameOpen}
        onRenamed={(values) => setMeta(values)}
      />
    </BuilderContext>
  );
}
