/**
 * Pure rules for what actually happened to a session (#230, ADR-0025).
 * No DB, no clock: callers pass `now`.
 */

/** How long a mentor has to answer a request before it expires. */
export const REQUEST_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export const REQUEST_EXPIRED_TYPE = "request_expired";

/**
 * When an unanswered request expires: at its start time (a past slot can't be
 * confirmed), or REQUEST_EXPIRY_MS after it was made, whichever comes first.
 */
export function requestExpiresAt(r: { startsAt: Date; createdAt: Date }): Date {
  const byAge = r.createdAt.getTime() + REQUEST_EXPIRY_MS;
  return new Date(Math.min(r.startsAt.getTime(), byAge));
}

export function isRequestExpired(
  r: { status: string; startsAt: Date; createdAt: Date },
  now: Date
): boolean {
  return r.status === "requested" && now >= requestExpiresAt(r);
}

export type HeldState = "held" | "not_held" | "unknown";

/**
 * Whether a completed session happened, from its participants' answers to
 * "Did it happen?" and whether anyone rated it. A single No wins: we'd rather
 * undercount than call a no-show held. No answer and no rating is unknown,
 * which is not counted as held.
 */
export function heldState(s: { answers: boolean[]; rated: boolean }): HeldState {
  if (s.answers.includes(false)) return "not_held";
  if (s.answers.includes(true) || s.rated) return "held";
  return "unknown";
}

export interface BaselineSession {
  mentorId: string;
  menteeId: string;
  status: string;
  held: HeldState | null; // null unless completed
}

export interface Baseline {
  requests: number;
  answered: number; // left "requested" other than by expiring
  answerRate: number | null; // answered / (answered + expired), as a percentage
  expired: number;
  stillWaiting: number;
  completed: number;
  held: number;
  notHeld: number;
  unknown: number;
  pairsWith2PlusHeld: number;
  activeMentors: number; // mentors with at least one held session
  avgHeldPerActiveMentor: number | null;
  avgHeldPerPair: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Aggregate counts for the baseline post (#230). Counts only: no ids leave this. */
export function summariseBaseline(rows: BaselineSession[]): Baseline {
  const by = (status: string) => rows.filter((r) => r.status === status).length;
  const expired = by("expired");
  const stillWaiting = by("requested");
  const answered = rows.length - expired - stillWaiting;
  const completed = rows.filter((r) => r.status === "completed");
  const heldRows = completed.filter((r) => r.held === "held");

  const perPair = new Map<string, number>();
  const perMentor = new Map<string, number>();
  for (const r of heldRows) {
    const pair = `${r.mentorId}:${r.menteeId}`;
    perPair.set(pair, (perPair.get(pair) ?? 0) + 1);
    perMentor.set(r.mentorId, (perMentor.get(r.mentorId) ?? 0) + 1);
  }
  const decided = answered + expired;

  return {
    requests: rows.length,
    answered,
    answerRate: decided > 0 ? Math.round((answered / decided) * 100) : null,
    expired,
    stillWaiting,
    completed: completed.length,
    held: heldRows.length,
    notHeld: completed.filter((r) => r.held === "not_held").length,
    unknown: completed.filter((r) => r.held === "unknown").length,
    pairsWith2PlusHeld: [...perPair.values()].filter((n) => n >= 2).length,
    activeMentors: perMentor.size,
    avgHeldPerActiveMentor: perMentor.size > 0 ? round1(heldRows.length / perMentor.size) : null,
    avgHeldPerPair: perPair.size > 0 ? round1(heldRows.length / perPair.size) : null,
  };
}
