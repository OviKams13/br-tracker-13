import { cookies } from "next/headers";
import { localNow, resolveTimeZone, TIME_ZONE_COOKIE } from "@/lib/dates";

/** Today for the device that sends the request (D-04). */
export async function requestToday(): Promise<string> {
  const zone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return localNow(resolveTimeZone(zone)).day;
}
