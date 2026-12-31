import { Suspense } from "react";
import { OfflinePage } from "@/components/offline/offline-page";
import { requirePageAccess } from "@/lib/guard";

/** Kept by the service worker, and shown when a page cannot be fetched. */
export default async function Offline() {
  await requirePageAccess();
  return (
    <Suspense>
      <OfflinePage />
    </Suspense>
  );
}
