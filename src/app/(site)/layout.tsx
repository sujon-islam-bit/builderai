import { Suspense } from "react";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

async function Header() {
  const user = await getCurrentUser();
  const row = user ? await prisma.user.findUnique({ where: { id: user.id }, select: { plan: true } }) : null;
  const plan = row?.plan === "pro" ? "pro" : "free";
  return <SiteHeader user={user} plan={plan} />;
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Suspense fallback={<SiteHeader user={null} pending />}>
        <Header />
      </Suspense>
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
