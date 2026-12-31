"use client";

/** Starts the queue and the service worker, once for the signed-in pages. */
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { registerServiceWorker } from "./register-sw";
import { start } from "./store";

export function SyncEngine() {
  const router = useRouter();
  const current = useRef(router);

  useEffect(() => {
    current.current = router;
  }, [router]);

  useEffect(() => {
    registerServiceWorker();
    // Not while the offline screens show: the gate reloads the page then.
    return start(() => {
      if (!document.querySelector("[data-local]")) current.current.refresh();
    });
  }, []);

  return null;
}
