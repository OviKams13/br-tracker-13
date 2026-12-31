"use client";

/**
 * The page the service worker keeps. It holds no data: everything on it comes
 * from the device.
 */
import { useEffect, useState } from "react";
import { LocalApp } from "./local-app";
import { reconnect, useStore } from "./store";

export function OfflinePage() {
  const offline = useStore((s) => s.offline);
  const ready = useStore((s) => s.ready);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    void reconnect().then(() => setChecked(true));
  }, []);

  // The connection is there: the real page.
  useEffect(() => {
    if (!checked || !ready || offline) return;
    const { pathname, search } = window.location;
    window.location.replace(pathname === "/offline" ? "/" : pathname + search);
  }, [checked, ready, offline]);

  return (
    <div data-local className="contents">
      <LocalApp />
    </div>
  );
}
