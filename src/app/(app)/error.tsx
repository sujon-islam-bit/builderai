"use client"; // Error boundaries must be Client Components

import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Catches unexpected errors in the signed-in pages (dashboard, assistant,
 * templates, personal). The app header and sidebar stay on screen.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors carry a `digest` that matches the server log entry.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <AlertTriangleIcon className="size-6" />
      </span>
      <h1 className="mt-4 text-lg font-semibold">Something went wrong</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        This page hit an unexpected error. Your saved agents are safe. Try again, or head back to the overview.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {/* `retry` re-fetches the segment from the server, then re-renders it. */}
        <Button onClick={() => retry()}>
          <RotateCcwIcon /> Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Go to overview</Link>
        </Button>
      </div>
      {digest && <p className="mt-4 font-mono text-[11px] text-muted-foreground">Error reference: {digest}</p>}
    </div>
  );
}
