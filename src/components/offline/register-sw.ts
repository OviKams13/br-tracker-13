/**
 * The service worker, in production only. `next dev` removes one left on the
 * same address by a production build, so that it never serves an old page.
 */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") {
    void navigator.serviceWorker
      .getRegistrations()
      .then((all) => all.forEach((one) => void one.unregister()));
    return;
  }
  void navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    // Signed in: the offline page can be fetched and kept.
    .then((registration) => registration.active?.postMessage("keep"))
    .catch(() => {});
}
