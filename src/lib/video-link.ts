/**
 * Pure rules for a mentor's own video link (ADR-0026). No I/O.
 *
 * The link is private: it is copied onto a session when the mentor confirms
 * it, and only that session's mentee sees it.
 */

export const VIDEO_URL_MAX_LENGTH = 500;

/**
 * Normalise what a mentor typed: trimmed, and empty means "no link".
 * Returns the link, null for none, or an error message to show.
 */
export function parseVideoUrl(input: string | null | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = (input ?? "").trim();
  if (value === "") return { ok: true, value: null };
  if (value.length > VIDEO_URL_MAX_LENGTH) {
    return { ok: false, error: `That link is too long (at most ${VIDEO_URL_MAX_LENGTH} characters).` };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "That doesn't look like a link. Paste the full address, starting with https://" };
  }
  if (url.protocol !== "https:") {
    return { ok: false, error: "Use a secure link that starts with https://" };
  }
  return { ok: true, value };
}
