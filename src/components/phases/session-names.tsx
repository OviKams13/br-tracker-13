import { sessionColor } from "@/lib/session-colors";
/** A read-only list of sessions with their colours. */
export function SessionNames({
  sessions,
}: {
  sessions: { id: string; name: string; color: number }[];
}) {
  return (
    <ul className="divide-y">
      {sessions.map((session) => (
        <li
          key={session.id}
          className="flex min-h-11 items-center gap-3 px-4 py-2 text-sm"
        >
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: sessionColor(session.color).hex }}
          />
          {session.name}
        </li>
      ))}
    </ul>
  );
}
