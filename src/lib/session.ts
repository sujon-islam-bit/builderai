import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Data Access Layer for authentication.
 *
 * Every Server Component, Server Action and Route Handler that touches user
 * data calls one of these helpers, so authorization is always checked on
 * the server, close to the data (never trust the client or the proxy alone).
 */

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, name, email, image: image ?? null };
}

/**
 * For pages and actions: redirect to sign-in when there is no session.
 *
 * `reauth=1` matters: the browser may still hold a session cookie the server
 * no longer accepts (expired, revoked, or left over from another app on the
 * same localhost port). The proxy sends signed-in-looking requests for
 * /sign-in back to the app, so without this flag the page would loop forever.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?reauth=1");
  return user;
}
