"use client";

import { type CSSProperties, useId } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const RAYS = [
  "M12 1.4v2.4",
  "m20.3 3.7-2.5 2.5",
  "M22.6 12h-2.4",
  "M12 22.6v-2.4",
  "M1.4 12h2.4",
  "m20.3 20.3-2.5-2.5",
  "m3.7 20.3 2.5-2.5",
  "m3.7 3.7 2.5 2.5",
];

const RAY =
  "origin-center motion-safe:transition-transform motion-safe:duration-[--toggle-spin--duration] motion-safe:delay-[calc(var(--toggle-spin--duration)*0.15)] motion-safe:dark:delay-0 dark:rotate-45 dark:scale-0";

const WIPE_STYLE_ID = "theme-wipe";

/** Injected so the build pipeline cannot drop the view-transition selectors. */
const WIPE_CSS = `
html[data-theme-vt="up"]::view-transition-old(root) {
  animation: none;
  mix-blend-mode: normal;
  z-index: 1;
}
html[data-theme-vt="up"]::view-transition-new(root) {
  mix-blend-mode: normal;
  z-index: 2;
  animation: theme-from-bottom 700ms cubic-bezier(0.76, 0, 0.24, 1) both;
}
@keyframes theme-from-bottom {
  from { clip-path: inset(100% 0 0 0); }
  to { clip-path: inset(0 0 0 0); }
}
`;

function ensureWipeCss() {
  if (document.getElementById(WIPE_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = WIPE_STYLE_ID;
  style.textContent = WIPE_CSS;
  document.head.appendChild(style);
}

/** Sun that spins into a moon. The new theme rises from the bottom, matching Skiper 26. */
export function ThemeToggle({ size = "icon" }: { size?: "icon" | "icon-sm" }) {
  const { setTheme } = useTheme();
  const clipId = `spin-${useId().replace(/:/g, "")}`;

  function toggle() {
    const root = document.documentElement;
    const next = root.classList.contains("dark") ? "light" : "dark";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const apply = () => {
      root.classList.remove("light", "dark");
      root.classList.add(next);
      setTheme(next);
    };
    if (reduce || typeof document.startViewTransition !== "function") {
      apply();
      return;
    }

    ensureWipeCss();
    root.dataset.themeVt = "up";
    const transition = document.startViewTransition(apply);
    transition.finished.finally(() => {
      delete root.dataset.themeVt;
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle theme"
      className={cn(
        "inline-flex items-center justify-center rounded-md text-foreground hover:bg-muted",
        size === "icon-sm" ? "size-7 text-base" : "size-8 text-xl",
      )}
    >
      <svg
        width="1em"
        height="1em"
        viewBox="0 0 24 24"
        aria-hidden
        style={{ "--toggle-spin--duration": "500ms" } as CSSProperties}
      >
        <defs>
          <clipPath id={clipId}>
            <path
              d="M0 0h25a1 1 0 0010 10v14H0Z"
              className="motion-safe:transition-[d,translate] motion-safe:duration-[--toggle-spin--duration] motion-safe:dark:delay-[calc(var(--toggle-spin--duration)*0.15)] dark:[d:path('M0_2h13a1_1_0_0010_10v14H0Z')] dark:not-supports-[d:path('M0_0')]:-translate-x-3.25 dark:not-supports-[d:path('M0_0')]:translate-y-0.5"
            />
          </clipPath>
        </defs>
        <g stroke="currentColor" strokeLinecap="round">
          <circle
            cx={12}
            cy={12}
            r={5}
            fill="currentColor"
            clipPath={`url(#${clipId})`}
            className="origin-center motion-safe:transition-transform motion-safe:duration-[--toggle-spin--duration] dark:scale-[1.7]"
          />
          {RAYS.map((d) => (
            <path key={d} d={d} fill="none" strokeWidth={2} className={RAY} />
          ))}
        </g>
      </svg>
    </button>
  );
}
