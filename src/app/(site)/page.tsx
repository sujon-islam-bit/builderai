import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

/**
 * The old course landing page is gone. The root now goes straight into the
 * product: signed-in users land on their Overview, everyone else on the
 * sign-in page. (An n8n-style public site is a later rework phase.)
 * The session read is runtime data, so it sits inside <Suspense> behind
 * connection() — the same pattern as the public form page.
 */
async function RootRedirect() {
  await connection();
  const user = await getCurrentUser();
  redirect(user ? "/dashboard" : "/sign-in");
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}
