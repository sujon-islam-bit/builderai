import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { getCurrentUser } from "@/lib/session";

async function AuthedBuilder({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect("/sign-in?reauth=1");
  return children;
}

export default function BuilderLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AuthedBuilder>
        <div className="flex h-dvh bg-background dark:bg-[#121212]">
          <AppSidebar flush />
          <div className="min-h-0 min-w-0 flex-1">{children}</div>
        </div>
      </AuthedBuilder>
    </Suspense>
  );
}
