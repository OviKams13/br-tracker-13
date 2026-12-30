/** The address of the Overview: the year of the graph, the day open, the length of the activity. */

/** Days of activity shown at first, and added by "Show more activity". */
export const ACTIVITY_PAGE = 10;

export type OverviewQuery = {
  /** Null = the last 12 months */
  year: number | null;
  day?: string;
  /** Pages of activity, 1 at first */
  pages: number;
};

export function overviewHref({ year, day, pages }: OverviewQuery): string {
  const params = new URLSearchParams();
  if (year !== null) params.set("year", String(year));
  if (day) params.set("day", day);
  if (pages > 1) params.set("pages", String(pages));
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

/** From the address: anything but a small whole number is one page. */
export function activityPages(value: unknown): number {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value)
    ? Number(value)
    : 1;
}
