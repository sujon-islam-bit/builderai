import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

/**
 * The old course landing page is gone. The root now goes straight into the
 * product: signed-in users land on their Overview, everyone else on the
 * sign-in page. (An n8n-style public site is a later rework phase.)
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  redirect(user ? "/dashboard" : "/sign-in");
}
