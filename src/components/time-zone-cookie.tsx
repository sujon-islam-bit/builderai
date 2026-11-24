"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TIME_ZONE_COOKIE } from "@/lib/time-zone";

/** Pages whose server-rendered output depends on the viewer's time zone. */
const ZONED_PAGES = ["/insights", "/executions/"];

/**
 * Saves the browser's time zone in a cookie so the server can show dates and
 * per-day charts in it. When the cookie was missing or out of date, a page
 * that shows dates is refreshed once.
 */
export function TimeZoneCookie() {
  const router = useRouter();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    const saved = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${TIME_ZONE_COOKIE}=`))
      ?.slice(TIME_ZONE_COOKIE.length + 1);
    if (saved && decodeURIComponent(saved) === zone) return;

    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    if (ZONED_PAGES.some((path) => window.location.pathname.startsWith(path))) router.refresh();
  }, [router]);

  return null;
}
