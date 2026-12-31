"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TIME_ZONE_COOKIE } from "@/lib/dates";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * Tells the server the time zone of the device (D-04). The page is read again
 * when the zone is new, so that "today" is right.
 */
export function TimeZoneCookie() {
  const router = useRouter();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    const cookie = `${TIME_ZONE_COOKIE}=${zone}`;
    if (document.cookie.split("; ").includes(cookie)) return;
    document.cookie = `${cookie}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
    // Without the check, a browser that blocks cookies would refresh forever.
    if (navigator.onLine && document.cookie.split("; ").includes(cookie)) {
      router.refresh();
    }
  }, [router]);

  return null;
}
