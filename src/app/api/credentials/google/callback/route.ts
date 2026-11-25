import { exchangeGoogleCode, gmailProfileEmail, saveGmailCredential } from "@/lib/credentials";
import { getCurrentUser } from "@/lib/session";

/**
 * GET /api/credentials/google/callback — Google sends the user back here
 * with a code; we exchange it for tokens, save the encrypted credential
 * and return to the Credentials page.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const base = process.env.NEXT_PUBLIC_APP_URL ?? url.origin;

  const cookies = new Map(
    (request.headers.get("cookie") ?? "")
      .split(";")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const i = c.indexOf("=");
        return [c.slice(0, i), c.slice(i + 1)] as const;
      }),
  );
  // When the connect started inside a project, land back on that project's
  // Credentials tab and file the credential there.
  const projectId = cookies.get("google_oauth_project")
    ? decodeURIComponent(cookies.get("google_oauth_project")!)
    : null;
  const back = (flag: string) =>
    Response.redirect(
      projectId ? `${base}/projects/${projectId}?tab=credentials&${flag}` : `${base}/personal/credentials?${flag}`,
      302,
    );

  const user = await getCurrentUser();
  if (!user) return Response.redirect(`${base}/sign-in`, 302);

  const stateCookie = cookies.get("google_oauth_state");
  const state = url.searchParams.get("state");
  if (!state || !stateCookie || state !== stateCookie) return back("error=state");

  const code = url.searchParams.get("code");
  if (!code) return back("error=denied");

  try {
    const tokens = await exchangeGoogleCode(code);
    const email = await gmailProfileEmail(tokens.accessToken);
    await saveGmailCredential(user.id, tokens, email, projectId);
    return back("connected=gmail");
  } catch {
    return back("error=failed");
  }
}
