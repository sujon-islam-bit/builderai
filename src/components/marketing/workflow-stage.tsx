"use client";

import {
  BotIcon,
  CalculatorIcon,
  ClockIcon,
  CloudSunIcon,
  GitForkIcon,
  GitPullRequestIcon,
  GlobeIcon,
  PlayIcon,
  SquareIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const NODE_W = 160;
const NODE_H = 56;
const STEP_MS = 1100;

type IconKey = "play" | "route" | "bot" | "search" | "calc" | "end" | "cloud" | "clock" | "git";

const ICONS: Record<IconKey, { icon: LucideIcon; tile: string }> = {
  play: { icon: PlayIcon, tile: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  route: { icon: GitForkIcon, tile: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  bot: { icon: BotIcon, tile: "bg-[#ffbcca] text-[#212121]" },
  search: { icon: GlobeIcon, tile: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  calc: { icon: CalculatorIcon, tile: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  end: { icon: SquareIcon, tile: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  cloud: { icon: CloudSunIcon, tile: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300" },
  clock: { icon: ClockIcon, tile: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  git: { icon: GitPullRequestIcon, tile: "bg-orange-500/15 text-orange-700 dark:text-orange-300" },
};

interface FlowNode {
  id: string;
  title: string;
  detail: string;
  icon: IconKey;
  x: number;
  y: number;
}

interface Slide {
  id: string;
  label: string;
  title: string;
  prompt: string;
  nodes: FlowNode[];
  edges: [string, string][];
}

const SLIDES: Slide[] = [
  {
    id: "route",
    label: "Route a question",
    title: "Question router",
    prompt: "Ask anything. A router sends math one way and research the other.",
    nodes: [
      { id: "start", title: "New question", detail: "Start", icon: "play", x: 16, y: 152 },
      { id: "router", title: "Route the ask", detail: "Router", icon: "route", x: 210, y: 152 },
      { id: "researcher", title: "Researcher", detail: "Agent", icon: "bot", x: 430, y: 28 },
      { id: "search", title: "Web search", detail: "Tool", icon: "search", x: 640, y: 28 },
      { id: "math", title: "Math", detail: "Agent", icon: "bot", x: 430, y: 248 },
      { id: "calc", title: "Calculator", detail: "Tool", icon: "calc", x: 640, y: 248 },
      { id: "end", title: "Answer", detail: "End", icon: "end", x: 824, y: 152 },
    ],
    edges: [
      ["start", "router"],
      ["router", "researcher"],
      ["researcher", "search"],
      ["router", "math"],
      ["math", "calc"],
      ["search", "end"],
      ["calc", "end"],
    ],
  },
  {
    id: "research",
    label: "Research",
    title: "Research assistant",
    prompt: "Search the web, check the figures, and answer with the source.",
    nodes: [
      { id: "start", title: "Question", detail: "Start", icon: "play", x: 24, y: 152 },
      { id: "agent", title: "Researcher", detail: "Agent", icon: "bot", x: 250, y: 152 },
      { id: "search", title: "Web search", detail: "Tool", icon: "search", x: 500, y: 36 },
      { id: "calc", title: "Calculator", detail: "Tool", icon: "calc", x: 500, y: 248 },
      { id: "end", title: "Cited answer", detail: "End", icon: "end", x: 780, y: 152 },
    ],
    edges: [
      ["start", "agent"],
      ["agent", "search"],
      ["agent", "calc"],
      ["search", "end"],
      ["calc", "end"],
    ],
  },
  {
    id: "review",
    label: "Review a PR",
    title: "Pull request review",
    prompt: "Paste a pull request URL. The agent fetches the diff and reviews it.",
    nodes: [
      { id: "start", title: "PR URL", detail: "Start", icon: "play", x: 24, y: 152 },
      { id: "agent", title: "Reviewer", detail: "Agent", icon: "bot", x: 250, y: 152 },
      { id: "pr", title: "Get pull request", detail: "Tool", icon: "git", x: 520, y: 36 },
      { id: "files", title: "Get the diff", detail: "Tool", icon: "git", x: 520, y: 248 },
      { id: "end", title: "Review notes", detail: "End", icon: "end", x: 800, y: 152 },
    ],
    edges: [
      ["start", "agent"],
      ["agent", "pr"],
      ["agent", "files"],
      ["pr", "end"],
      ["files", "end"],
    ],
  },
  {
    id: "weather",
    label: "Weather",
    title: "Weather bot",
    prompt: "Ask about a city. The agent checks the forecast and the local time.",
    nodes: [
      { id: "start", title: "City and day", detail: "Start", icon: "play", x: 24, y: 152 },
      { id: "agent", title: "Forecaster", detail: "Agent", icon: "bot", x: 270, y: 152 },
      { id: "weather", title: "Weather", detail: "Tool", icon: "cloud", x: 540, y: 36 },
      { id: "clock", title: "Local time", detail: "Tool", icon: "clock", x: 540, y: 248 },
      { id: "end", title: "Advice", detail: "End", icon: "end", x: 810, y: 152 },
    ],
    edges: [
      ["start", "agent"],
      ["agent", "weather"],
      ["agent", "clock"],
      ["weather", "end"],
      ["clock", "end"],
    ],
  },
];

function curve(a: FlowNode, b: FlowNode) {
  const x1 = a.x + NODE_W;
  const y1 = a.y + NODE_H / 2;
  const x2 = b.x;
  const y2 = b.y + NODE_H / 2;
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

function Board({ slide, step, reduced }: { slide: Slide; step: number; reduced: boolean }) {
  const byId = new Map(slide.nodes.map((node) => [node.id, node]));
  return (
    <div className="relative h-[360px] w-[1000px]" aria-hidden>
      <svg className="absolute inset-0 size-full" viewBox="0 0 1000 360" fill="none">
        {slide.edges.map(([fromId, toId]) => {
          const from = byId.get(fromId);
          const to = byId.get(toId);
          if (!from || !to) return null;
          const toIndex = slide.nodes.findIndex((node) => node.id === toId);
          const hot = !reduced && toIndex > 0 && toIndex <= step;
          return (
            <path
              key={`${fromId}-${toId}`}
              d={curve(from, to)}
              stroke={hot ? "var(--brand)" : "var(--muted-foreground)"}
              strokeOpacity={hot ? 1 : 0.45}
              strokeWidth="1.5"
              strokeDasharray={hot ? undefined : "4 4"}
            />
          );
        })}
      </svg>
      {slide.nodes.map((node, index) => {
        const meta = ICONS[node.icon];
        const Icon = meta.icon;
        const reached = reduced || index <= step;
        const current = !reduced && index === step;
        return (
          <div
            key={node.id}
            className={cn(
              "absolute flex w-40 flex-col justify-center rounded-xl border bg-background px-3 py-2 shadow-sm transition-all duration-500",
              reached ? "opacity-100" : "opacity-35",
              current && "border-brand ring-2 ring-brand/40",
            )}
            style={{ left: node.x, top: node.y, height: NODE_H }}
          >
            <div className="flex items-center gap-2">
              <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-lg", meta.tile)}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[10px] tracking-[0.08em] text-muted-foreground uppercase">{node.detail}</div>
                <div className="truncate text-sm font-medium">{node.title}</div>
              </div>
              {current && <span className="ml-auto size-1.5 shrink-0 animate-ping rounded-full bg-brand" />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Auto-playing hero: the prompt, the example, and a run walking the canvas stay in step. */
export function WorkflowStage() {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const slide = SLIDES[index] ?? SLIDES[0];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (reduced || paused) return;
    const timer = window.setTimeout(() => {
      const count = SLIDES[index]?.nodes.length ?? 1;
      if (step + 1 < count) setStep(step + 1);
      else {
        setIndex((index + 1) % SLIDES.length);
        setStep(0);
      }
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [reduced, paused, index, step]);

  function choose(next: number) {
    setIndex(next);
    setStep(0);
  }

  return (
    <div
      className="mx-auto mt-10 max-w-6xl px-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <p aria-live="polite" className="mx-auto max-w-2xl text-center text-base text-pretty sm:text-lg">
        {slide.prompt}
      </p>
      <div className="mt-6 overflow-hidden rounded-[28px] bg-[#f0f0f0] p-2 sm:p-3 dark:bg-[#1c1c1c]">
        <div className="overflow-hidden rounded-[22px] bg-white dark:bg-[#121212]">
          <div className="flex items-center gap-1.5 border-b px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-red-400/80" />
            <span className="size-2.5 rounded-full bg-amber-400/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
            <span className="ml-3 text-xs tracking-[0.08em] text-muted-foreground uppercase">{slide.title}</span>
          </div>
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-700 ease-out motion-reduce:transition-none"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {SLIDES.map((item, itemIndex) => (
                <div
                  key={item.id}
                  className="w-full min-w-0 shrink-0 basis-full overflow-x-auto bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:18px_18px]"
                >
                  <Board slide={item} step={itemIndex === index ? step : -1} reduced={reduced} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2 overflow-x-auto px-2 py-1" role="tablist">
        {SLIDES.map((item, itemIndex) => {
          const selected = itemIndex === index;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => choose(itemIndex)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-[12px] tracking-[0.08em] uppercase",
                selected ? "bg-white text-foreground shadow-sm dark:bg-[#232323]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
