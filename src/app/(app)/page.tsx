import { DayRefresh } from "@/components/day-refresh";
import { ServerData } from "@/components/offline/server-data";
import { OverviewScreen } from "@/components/overview/overview-screen";
import { withDb } from "@/db/client";
import { requirePageAccess } from "@/lib/guard";
import { overviewProps } from "@/lib/overview-props";
import { renderStamp, requestNow } from "@/lib/request-day";
import { readData } from "@/services/data";

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  await requirePageAccess();
  const params = await searchParams;
  const now = await requestNow();
  const data = await withDb(readData);

  return (
    <>
      <DayRefresh now={now.dateTime} />
      <ServerData stamp={renderStamp()} />
      <OverviewScreen {...overviewProps(data, now.day, params)} />
    </>
  );
}
