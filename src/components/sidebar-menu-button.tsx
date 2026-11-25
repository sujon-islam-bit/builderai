"use client";

import { MenuIcon } from "lucide-react";

/**
 * Phone-only menu button for the app header. The sidebar itself lives in
 * AppSidebar; this just asks it to open (it renders as a slide-in drawer
 * below the lg breakpoint). Hidden on desktop, where the sidebar is static.
 */
export function SidebarMenuButton() {
  return (
    <button
      type="button"
      aria-label="Open menu"
      onClick={() => window.dispatchEvent(new Event("builderai:toggle-sidebar"))}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-accent lg:hidden"
    >
      <MenuIcon className="size-5" />
    </button>
  );
}
