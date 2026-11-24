import { Suspense } from "react";

// NOTE (Zara, 2026-11-24): this file exists in the teacher's tree
// (seen in his Explorer in Chapter 11) but its contents were never
// shown on screen. This is the minimal standard wrapper — the
// /launching page reads useSearchParams, which Next.js requires
// to sit inside a Suspense boundary. Replace line-for-line if a
// later chapter ever shows the real contents.
export default function LaunchingLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
