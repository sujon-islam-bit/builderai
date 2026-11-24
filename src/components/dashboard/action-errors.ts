"use client";

import { unstable_rethrow } from "next/navigation";

/**
 * Friendly text for a Server Action call that threw instead of returning `{ ok: false }` (network drop, server or database error, redeploy).
 * Callers catch these errors themselves: an error that escapes an async `startTransition` is rethrown by React during render and replaces the page
 * with the error screen, losing anything the user hasn't saved.
 */


export function actionErrorMessage(error: unknown): string {
  console.error(error);
  // `redirect()` in an action (e.g. an expired session) also rejects the call.
  // The router has already started that navigation, so only explain it here.
  if (isNextNavigation(error)) return "Your session has ended. Sign in again to continue.";
  return "Something went wrong or the connection dropped. Try again in a moment.";
}

/** True for Next.js control-flow errors (redirect, notFound). `unstable_rethrow` throws exactly those. */
function isNextNavigation(error: unknown) {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}
