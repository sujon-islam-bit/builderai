"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const LINES = ["Point at the step", "Wire a tool, then ask", "The graph is the run"] as const
;
/** One line of copy. A shimmer runs across it, then the phrase changes. */
export function LineCue({ className }: { className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const id = window.setInterval(() => setIndex((n) => (n + 1) % LINES.length), 3200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <p className={cn("truncate text-xs", className)} aria-hidden>
      <span key={index} className="line-cue motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
        {LINES[index]}
      </span>
    </p>
  );
}
