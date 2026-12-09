/**
 * Formats a session time for an email, in the recipient's time zone when we
 * know it. Email is rendered on the server, so without a zone the reader gets
 * UTC — explicit, never the server's own zone by accident.
 *
 * `timeZone` is an IANA name (e.g. "Asia/Singapore"). An unknown or invalid
 * zone falls back to UTC rather than failing the send.
 */
export function formatEmailDateTime(iso: string, timeZone?: string | null): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };
  const date = new Date(iso);
  try {
    return date.toLocaleString("en-US", { ...options, timeZone: timeZone || "UTC" });
  } catch {
    return date.toLocaleString("en-US", { ...options, timeZone: "UTC" });
  }
}
