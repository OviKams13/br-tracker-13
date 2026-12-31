/**
 * The service worker, built once per deployment: its first line changes, so the
 * browser installs the new one. The address never changes.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const source = await readFile(
    join(process.cwd(), "src/sw/service-worker.js"),
    "utf8",
  );
  const head = `const VERSION = ${JSON.stringify(process.env.BUILD_STAMP)};
const OFFLINE = "/offline";
`;
  return new Response(head + source, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-cache",
    },
  });
}
