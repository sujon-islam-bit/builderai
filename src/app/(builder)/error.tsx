"use client"; // Error boundaries must be Client Components

import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Catches unexpected errors in the full-screen builder. The sidebar stays on screen. */
export default function BuilderError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors carry a `digest` that matches the server log entry.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div className="flex h-full flex-col items-center justify-center px-4 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <AlertTriangleIcon className="size-6" />
      </span>
      <h1 className="mt-4 text-lg font-semibold">The builder ran into a problem</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        Everything you saved is safe. Try again to reload the agent from your last save.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {/* `retry` re-fetches the agent from the server, then re-renders the builder. */}
        <Button onClick={() => retry()}>
          <RotateCcwIcon /> Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
      {digest && <p className="mt-4 font-mono text-[11px] text-muted-foreground">Error reference: {digest}</p>}
    </div>
  );
}
