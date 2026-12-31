"use client";

/**
 * Changes the address. Online, through the router, which reads the new page.
 * Offline, through the history of the browser only: nothing can be read.
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useOffline } from "./store";

export type Navigate = {
  push: (href: string, options?: { scroll?: boolean }) => void;
  replace: (href: string, options?: { scroll?: boolean }) => void;
  back: () => void;
};

export function useNavigate(): Navigate {
  const router = useRouter();
  const offline = useOffline();
  return useMemo(
    () =>
      offline
        ? {
            push: (href) => window.history.pushState(null, "", href),
            replace: (href) => window.history.replaceState(null, "", href),
            back: () => window.history.back(),
          }
        : router,
    [offline, router],
  );
}
