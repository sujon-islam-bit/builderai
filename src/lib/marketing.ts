/**
 * The old course marketing site is gone (Sujon's order, 2026-11-25: nothing
 * old stays — the product follows n8n's structure, and an n8n-style public
 * site is a later rework phase). These exports remain, emptied, only so the
 * unrendered marketing components still compile; every old page redirects
 * into the app.
 */
export const NAV: { href: string; label: string }[] = [];

export const FOOTER: { title: string; links: { href: string; label: string }[] }[] = [];

export const SITE_PATHS = ["/"] as const;

export interface UseCase {
  id: string;
  role: string;
  title: string;
  body: string;
  steps: string[];
  href: string;
}

export const USE_CASES: UseCase[] = [];

export const PILLARS: { title: string; body: string }[] = [];

export const IN_THE_APP: string[] = [];

export const NOT_BUILT: string[] = [];
