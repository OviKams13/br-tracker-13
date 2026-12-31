/**
 * "Can the server be reached?" Any answer means yes, a refusal too, so it needs
 * no database and shows nothing.
 */
export function GET() {
  return new Response(null, { status: 204 });
}
