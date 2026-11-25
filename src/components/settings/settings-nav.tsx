"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; badge?: string };
type NavGroup = { title: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  { title: "Personal", items: [{ href: "/settings/personal", label: "Profile & preferences" }] },
  {
    title: "People & access",
    items: [
      { href: "/settings/users", label: "Users" },
      { href: "/settings/roles", label: "Roles" },
      { href: "/settings/authentication", label: "Authentication" },
    ],
  },
  {
    title: "AI",
    items: [
      { href: "/settings/mcp", label: "Instance-level MCP" },
      { href: "/settings/assistant", label: "Assistant" },
      { href: "/settings/agents", label: "Agents", badge: "Preview" },
      { href: "/settings/context", label: "Context", badge: "Preview" },
      { href: "/settings/chat", label: "Chat", badge: "Preview" },
    ],
  },
  { title: "Integrations", items: [{ href: "/settings/community-nodes", label: "Community nodes" }] },
  {
    title: "Security",
    items: [
      { href: "/settings/policies", label: "Policies" },
      { href: "/settings/external-secrets", label: "External secrets" },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/settings/environments", label: "Environments" },
      { href: "/settings/log-streaming", label: "Log streaming" },
      { href: "/settings/automations", label: "Automations" },
    ],
  },
  { title: "Billing", items: [{ href: "/settings/billing", label: "Credits" }] },
];

export function SettingsNav({ creditsLeft }: { creditsLeft: number }) {
  const pathname = usePathname();
  const [aboutOpen, setAboutOpen] = useState(false);
  return (
    <div className="flex h-full flex-col">
      <nav className="flex flex-row gap-1 overflow-x-auto p-3 lg:grid lg:grid-cols-[minmax(0,1fr)] lg:gap-4 lg:overflow-y-auto">
        {GROUPS.map((group) => (
          <div key={group.title} className="contents lg:block lg:space-y-0.5">
            <p className="hidden px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase lg:block">
              {group.title}
            </p>
            {group.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm",
                    active ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-accent/60",
                  )}
                >
                  <span className="truncate">{item.label}</span>
                  {item.href === "/settings/billing" ? (
                    <Badge className="shrink-0 bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                      {creditsLeft} left
                    </Badge>
                  ) : item.badge ? (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {item.badge}
                    </Badge>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="hidden border-t p-3 lg:block">
        <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground">
              BuilderAI — about
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>About BuilderAI</DialogTitle>
              <DialogDescription>
                Build AI agents and automations by chatting — no code needed.
              </DialogDescription>
            </DialogHeader>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Product</dt>
                <dd className="font-medium">BuilderAI (working title)</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Your plan</dt>
                <dd className="font-medium">See Billing → Credits</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Support</dt>
                <dd className="font-medium">From the profile menu</dd>
              </div>
            </dl>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
