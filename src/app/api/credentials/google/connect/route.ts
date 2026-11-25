import { randomBytes } from "node:crypto";
import { googleAuthUrl, googleOAuthConfigured } from "@/lib/credentials";
import { getCurrentUser } from "@/lib/session";

/**
 * GET /api/credentials/google/connect — start the Google OAuth flow for a
 * Gmail credential. The state cookie ties the callback to this user.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!googleOAuthConfigured()) {
    return Response.json(
      { error: "Google sign-in is not configured on this server yet (missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)." },
      { status: 503 },
    );
  }
  const state = randomBytes(24).toString("hex");
  const response = Response.redirect(googleAuthUrl(state), 302);
  response.headers.append(
    "Set-Cookie",
    `google_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
  return response;
}
