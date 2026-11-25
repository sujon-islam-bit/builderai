"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS: { href: string; label: string }[] = [
  { href: "/dashboard", label: "Overview" },
  { href: "/personal", label: "Workflows" },
  { href: "/templates", label: "Templates" },
  { href: "/executions", label: "Executions" },
];

/** The home tab bar, mirroring n8n's Home: Overview / Workflows / Templates /
 * Executions / Evaluations (Evaluations arrives with its clone phase). */
export function HomeTabs() {
  const pathname = usePathname();
  return (
    <div className="border-b">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-1 overflow-x-auto px-4 sm:px-6">
        {TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
                active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
        <span className="flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-muted-foreground/70">
          Evaluations
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">Soon</span>
        </span>
      </div>
    </div>
  );
}
