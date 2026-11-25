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
  const back = (flag: string) => Response.redirect(`${base}/personal/credentials?${flag}`, 302);

  const user = await getCurrentUser();
  if (!user) return Response.redirect(`${base}/sign-in`, 302);

  const stateCookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("google_oauth_state="))
    ?.split("=")[1];
  const state = url.searchParams.get("state");
  if (!state || !stateCookie || state !== stateCookie) return back("error=state");

  const code = url.searchParams.get("code");
  if (!code) return back("error=denied");

  try {
    const tokens = await exchangeGoogleCode(code);
    const email = await gmailProfileEmail(tokens.accessToken);
    await saveGmailCredential(user.id, tokens, email);
    return back("connected=gmail");
  } catch {
    return back("error=failed");
  }
}
