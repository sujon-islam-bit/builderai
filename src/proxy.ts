import { getSessionCookie } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";

/**
 * Next.js 16 Proxy (formerly Middleware).
 *
 * Optimistic only: a session cookie is not proof of a valid session.
 * Pages still call `getCurrentUser()` / `requireUser()`.
 *
 * A stale cookie must not bounce. Signed-out redirects to sign-in include
 * `reauth=1`, and this file does not send that request back to the app.
 */

const AUTH_PAGES = ["/sign-in", "/sign-up"];

function isAuthPage(pathname: string) {
  return AUTH_PAGES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasCookie = Boolean(getSessionCookie(request));

  if (isAuthPage(pathname)) {
    // Only page visits are redirected. Server Actions are POSTs to the page URL,
    // and redirecting them breaks the action instead of moving the user.
    const isPageVisit = request.method === "GET" || request.method === "HEAD";
    if (isPageVisit && hasCookie && request.nextUrl.searchParams.get("reauth") !== "1") {
      return NextResponse.redirect(new URL("/assistant", request.url));
    }
    return NextResponse.next();
  }

  if (hasCookie) return NextResponse.next();

  const url = new URL("/sign-in", request.url);
  url.searchParams.set("reauth", "1");
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/personal",
    "/personal/:path*",
    "/assistant/:path*",
    "/agents/:path*",
    "/templates/:path*",
    "/executions",
    "/executions/:path*",
    "/insights",
    "/insights/:path*",
    "/launching",
    "/launching/:path*",
    "/welcome",
    "/welcome/:path*",
    "/sign-in",
    "/sign-up",
  ],
};
