"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort error screen for errors no segment `error.tsx` caught (including
 * the root layout). It replaces the root layout, so it renders its own
 * <html>/<body> and imports the global styles itself. The light theme matches
 * the app's default.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void })
{
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 text-center font-sans text-foreground antialiased">
        <title>Something went wrong · BuilderAI</title>
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          BuilderAI hit an unexpected error. Your saved agents are safe. Try again, or go back to the home page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => retry()}
            className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          >
            Try again
          </button>
          <Link href="/" className="inline-flex h-9 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted">
            Go home
          </Link>
        </div>
        {digest && <p className="mt-4 font-mono text-[11px] text-muted-foreground">Error reference: {digest}</p>}
      </body>
    </html>
  );
}
