"use client";

/**
 * Online, the pages of the server. When the connection drops on the Overview, or
 * when the service worker opened the offline page, the screens of the device.
 *
 * A page already open elsewhere stays: an editor keeps its draft, and its
 * buttons are disabled.
 */
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState } from "react";
import { LocalApp } from "./local-app";
import { useStore } from "./store";

export function OfflineGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const offline = useStore((s) => s.offline);
  const hasCopy = useStore((s) => s.data !== null);
  const [dropped, setDropped] = useState(false);

  if (offline && hasCopy && path === "/" && !dropped) setDropped(true);

  // Back online: the server's page again, and its newest version.
  useEffect(() => {
    if (dropped && !offline) window.location.reload();
  }, [dropped, offline]);

  if (!dropped) return children;
  return (
    <div data-local className="contents">
      <Suspense>
        <LocalApp />
      </Suspense>
    </div>
  );
}
