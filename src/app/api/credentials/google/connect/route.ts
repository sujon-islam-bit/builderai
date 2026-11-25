import { randomBytes } from "node:crypto";
import { googleAuthUrl, googleOAuthConfigured } from "@/lib/credentials";
import { getCurrentUser } from "@/lib/session";

/**
 * GET /api/credentials/google/connect — start the Google OAuth flow for a
 * Gmail credential. The state cookie ties the callback to this user.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!googleOAuthConfigured()) {
    return Response.json(
      { error: "Google sign-in is not configured on this server yet (missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)." },
      { status: 503 },
    );
  }
  const state = randomBytes(24).toString("hex");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  // NOTE: Response.redirect() returns a response whose headers are
  // immutable — appending Set-Cookie to it throws "TypeError: immutable".
  // Build the redirect by hand on a fresh, mutable Headers instead.
  const headers = new Headers();
  headers.set("Location", googleAuthUrl(state));
  headers.append(
    "Set-Cookie",
    `google_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
  // "Create in" context: when the connect starts inside a project, remember
  // it so the callback files the new credential into that project.
  const project = new URL(request.url).searchParams.get("project");
  if (project) {
    headers.append(
      "Set-Cookie",
      `google_oauth_project=${encodeURIComponent(project)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
    );
  }
  return new Response(null, { status: 302, headers });
}
