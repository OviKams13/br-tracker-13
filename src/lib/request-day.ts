import { cookies } from "next/headers";
import {
  type LocalNow,
  localNow,
  resolveTimeZone,
  TIME_ZONE_COOKIE,
} from "@/lib/dates";

/** Now for the device that sends the request (D-04). */
export async function requestNow(): Promise<LocalNow> {
  const zone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return localNow(resolveTimeZone(zone));
}

export async function requestToday(): Promise<string> {
  return (await requestNow()).day;
}

/** A new number at each render of a page: the device reads the data again. */
export function renderStamp(): number {
  return Date.now();
}
