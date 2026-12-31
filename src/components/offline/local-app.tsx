"use client";

/**
 * The screens computed on the device from its copy and its queue. "Today" is the
 * day of the device (D-16).
 */
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { OverviewScreen } from "@/components/overview/overview-screen";
import { PhasesScreen } from "@/components/phases/phases-screen";
import { localNow, resolveTimeZone } from "@/lib/dates";
import { overviewProps } from "@/lib/overview-props";
import { applyOperations } from "@/lib/queue";
import { changeHistory, phasesView } from "@/lib/views";
import { useStore } from "./store";

const deviceDay = () =>
  localNow(resolveTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone))
    .day;

/** Follows midnight while the page stays open. */
function useDeviceDay(): string {
  const [day, setDay] = useState(deviceDay);
  useEffect(() => {
    const read = () => setDay(deviceDay());
    const timer = setInterval(read, 5_000);
    document.addEventListener("visibilitychange", read);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);
  return day;
}

function Message({ children }: { children: string }) {
  return <p className="text-muted p-6 text-center text-sm">{children}</p>;
}

export function LocalApp() {
  const path = usePathname();
  const params = useSearchParams();
  const today = useDeviceDay();
  const data = useStore((s) => s.data);
  const pending = useStore((s) => s.pending);
  const ready = useStore((s) => s.ready);

  if (!ready) return <Message>Loading…</Message>;
  if (!data) {
    return (
      <Message>
        Nothing is saved on this device yet. Open the app once with a
        connection.
      </Message>
    );
  }
  if (path === "/phases/new") return <Message>Needs internet</Message>;

  const local = applyOperations(
    data,
    pending.map((item) => item.op),
  );
  if (path === "/phases") {
    return (
      <PhasesScreen
        view={phasesView(local, today)}
        changes={changeHistory(local, today)}
        today={today}
      />
    );
  }
  return (
    <OverviewScreen
      {...overviewProps(local, today, Object.fromEntries(params))}
    />
  );
}
