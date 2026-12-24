/**
 * Pure rules for the day-before session reminder (#211). No DB, no clock.
 *
 * The reminder job runs once a day. Each run covers confirmed sessions that
 * start between 12 and 36 hours after it, so consecutive daily runs tile time:
 * every session falls into exactly one run, and its reminder arrives between
 * 12 and 36 hours ahead. "Already reminded" is recorded by the notification
 * itself, so repeated or concurrent runs send nothing twice (as ADR-0017).
 */

const HOUR_MS = 60 * 60 * 1000;

/** The earliest a reminder goes out before a session starts. */
export const REMINDER_MIN_LEAD_MS = 12 * HOUR_MS;
/** The latest a reminder goes out before a session starts (one daily run later). */
export const REMINDER_MAX_LEAD_MS = 36 * HOUR_MS;

export const SESSION_REMINDER_TYPE = "session_reminder";

/** Sessions starting in [from, to) are reminded by the run at `now`. */
export function reminderWindow(now: Date): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() + REMINDER_MIN_LEAD_MS),
    to: new Date(now.getTime() + REMINDER_MAX_LEAD_MS),
  };
}

/** Stable key for a (session, participant) pair; also the email idempotency key. */
export function reminderKey(sessionId: string, userId: string): string {
  return `session-reminder:${sessionId}:${userId}`;
}
