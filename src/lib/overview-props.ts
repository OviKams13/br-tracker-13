/** The Overview for one address, from the rows: the same online and offline. */
import type { AppData } from "./app-data";
import { isDay } from "./dates";
import { activityPages } from "./overview-url";
import { activity, dayDetail, graphView, todayView } from "./views";

export type OverviewParams = { year?: unknown; day?: unknown; pages?: unknown };

export function overviewProps(
  data: AppData,
  today: string,
  { year, day, pages: asked }: OverviewParams,
) {
  const pages = activityPages(asked);
  // A day to come, or anything that is not a day, opens nothing.
  const openDay =
    typeof day === "string" && isDay(day) && day <= today ? day : undefined;
  const graph = graphView(data, today, year);
  return {
    today,
    view: todayView(data, today),
    graph,
    // Always from today, whatever year the graph shows.
    activity: activity(data, today, pages),
    detail: openDay ? dayDetail(data, openDay) : null,
    query: { year: graph.year, day: openDay, pages },
  };
}
