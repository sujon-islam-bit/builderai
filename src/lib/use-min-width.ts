"use client";

import { useEffect, useState } from "react";

/**
 * Whether the viewport is at least `px` wide, or null before the browser has
 * measured it (the server render and the first paint). With null, the caller
 * can let CSS breakpoints pick the first layout instead of guessing.
 */
export function useMeasuredMinWidth(px: number): boolean | null {
  const [matches, setMatches] = useState<boolean | null>(null);

  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${px}px)`);
    const apply = () => setMatches(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [px]);

  return matches;
}

/** True when the viewport matches. Starts true so the desktop layout is the first paint. */
export function useMinWidth(px: number) {
  return useMeasuredMinWidth(px) ?? true;
}
