/**
 * Pure rules for the day-before session reminder (#211). No DB, no clock.
 *
 * The reminder job runs once a day. Each run covers confirmed sessions that
 * start between 12 and 38 hours after it: one day plus a 2-hour overlap with
 * the next run. The overlap absorbs a cron that fires late in its hour (runs
 * 23–25h apart still leave no gap), so every session falls into at least one
 * run and its reminder arrives 12–38 hours ahead. "Already reminded" is
 * recorded by the notification itself, so a session that falls into two runs,
 * or repeated or concurrent runs, still send nothing twice (as ADR-0017).
 */

import { formatEmailDateTime } from "@/lib/email-time";

const HOUR_MS = 60 * 60 * 1000;

/** The earliest a reminder goes out before a session starts. */
export const REMINDER_MIN_LEAD_MS = 12 * HOUR_MS;
/** The latest a reminder goes out before a session starts: one day after the earliest, plus a 2h overlap. */
export const REMINDER_MAX_LEAD_MS = 38 * HOUR_MS;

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

/** The reminder email's subject: when, in the recipient's time zone, and with whom. */
export function reminderSubject(partnerName: string, startsAt: Date | string, timeZone?: string | null): string {
  const iso = typeof startsAt === "string" ? startsAt : startsAt.toISOString();
  return `Coming up ${formatEmailDateTime(iso, timeZone)}: your session with ${partnerName}`;
}
