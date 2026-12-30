/**
 * Prints only the messages of an error: a driver error object can carry the
 * whole connection settings, and these logs are read on Vercel.
 */
export function reportFailure(label: string, error: unknown): void {
  const messages: string[] = [];
  for (let e = error; e instanceof Error; e = e.cause) messages.push(e.message);
  console.error(`${label}: ${messages.join(" | ") || "unknown error"}`);
  process.exitCode = 1;
}
