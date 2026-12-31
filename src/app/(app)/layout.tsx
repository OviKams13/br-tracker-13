import { Header } from "@/components/header";
import { OfflineGate } from "@/components/offline/gate";
import { RefusedNotice } from "@/components/offline/status";
import { SyncEngine } from "@/components/offline/sync-engine";

/** Every page behind the access code. Each page still checks the cookie. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // A page marked `data-fit` takes exactly the height of a large screen.
    <div className="fit:has-data-fit:h-dvh flex min-h-dvh flex-col">
      <Header />
      <RefusedNotice />
      <SyncEngine />
      <OfflineGate>{children}</OfflineGate>
    </div>
  );
}
