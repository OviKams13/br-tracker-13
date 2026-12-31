import { type NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_PATH, isValidAccessToken } from "@/lib/access";
import { accessEnv } from "@/lib/env";

/**
 * First barrier in front of every page. A page is redirected to the access page;
 * any other request (a server action is a POST) is refused.
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === ACCESS_PATH) return NextResponse.next();

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const { ACCESS_COOKIE_SECRET } = accessEnv();
  if (await isValidAccessToken(token, ACCESS_COOKIE_SECRET)) {
    return NextResponse.next();
  }

  // `fetch` would follow a redirect and read the access page as data.
  const page = !request.nextUrl.pathname.startsWith("/api/");
  if (page && (request.method === "GET" || request.method === "HEAD")) {
    return NextResponse.redirect(new URL(ACCESS_PATH, request.url));
  }
  return new NextResponse("Access denied", { status: 401 });
}

// Public: the files of Next.js, the icons, the manifest and the service worker.
export const config = {
  matcher: [
    "/((?!_next/|icons/|favicon\\.ico$|manifest\\.webmanifest$|sw\\.js$).*)",
  ],
};
