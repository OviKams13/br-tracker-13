"use client";

/**
 * Reads the page again when the day changes and when the tab comes back, so that
 * "Today" is the right day and shows what another device did.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useOffline } from "@/components/offline/store";
import { secondsUntilNextDay } from "@/lib/dates";

const TICK_MS = 5_000;

export function DayRefresh({ now }: { now: string }) {
  const router = useRouter();
  const offline = useOffline();

  useEffect(() => {
    // Only the time elapsed on the device is used, never its date: a wrong
    // device clock changes nothing. It also counts the time spent asleep.
    const due = Date.now() + secondsUntilNextDay(now) * 1000;
    const read = () => {
      // Without a connection, a refresh would leave the app for an error page.
      const visible = document.visibilityState === "visible";
      if (visible && navigator.onLine && !offline) {
        router.refresh();
      }
    };
    const timer = setInterval(() => {
      if (Date.now() >= due) read();
    }, TICK_MS);
    document.addEventListener("visibilitychange", read);
    window.addEventListener("online", read);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
      window.removeEventListener("online", read);
    };
  }, [now, offline, router]);

  return null;
}
