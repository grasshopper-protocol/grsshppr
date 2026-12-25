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

/** How long after a request's expiry moment the expiry is still news to anyone. */
export const EXPIRY_NOTIFY_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * Whether expiring this request should tell anyone: only when it became due
 * (requestExpiresAt) within the last EXPIRY_NOTIFY_WINDOW_MS. Older requests
 * expire silently, so the job's first run, or a run after an outage, doesn't
 * send a burst of emails about requests from months ago (#230).
 */
export function shouldNotifyExpiry(r: { startsAt: Date; createdAt: Date }, now: Date): boolean {
  const at = requestExpiresAt(r).getTime();
  return at <= now.getTime() && now.getTime() - at <= EXPIRY_NOTIFY_WINDOW_MS;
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

/**
 * Whether a completed session counts towards the mentor's PUBLIC "N sessions
 * held": only the mentor's own word does — they said Yes or rated it, and
 * didn't say No. The mentee's answers and rating are ignored, so a mentee's
 * private "No" can never show up as a change on the mentor's profile (with few
 * users, the mentor could tell who said it). isPublicHeldSession() in
 * src/core/booking/queries.ts is the same rule as SQL. Private counts (the
 * dashboard, the baseline) use heldState(), which listens to both sides.
 */
export function publicHeld(s: {
  mentorAnswer: boolean | null;
  mentorRated: boolean;
  menteeAnswer: boolean | null;
  menteeRated: boolean;
}): boolean {
  if (s.mentorAnswer === false) return false;
  return s.mentorAnswer === true || s.mentorRated;
}

export interface BaselineSession {
  mentorId: string;
  menteeId: string;
  status: string;
  held: HeldState | null; // null unless completed
}

export interface Baseline {
  requests: number;
  leftRequested: number; // confirmed, completed, or cancelled by either side
  cancelled: number;
  expired: number;
  leftRequestedRate: number | null; // leftRequested / (leftRequested + expired), as a percentage
  stillWaiting: number;
  completed: number;
  held: number;
  notHeld: number;
  unknown: number;
  outcomeResponseRate: number | null; // (held + notHeld) / completed, as a percentage
  pairsWith2PlusHeld: number;
  mentorsWithRequests: number;
  mentorsWith1PlusConfirmed: number; // a session that was confirmed (confirmed or completed now)
  activeMentors: number; // mentors with at least one held session
  mentorsWith5PlusHeld: number;
  avgHeldPerActiveMentor: number | null;
  avgHeldPerPair: number | null;
  /** Fewer than SMALL_NUMBERS_MIN_MENTORS mentors: per-mentor figures would identify someone. */
  smallNumbers: boolean;
}

/** Below this many mentors, figures that could point at one mentor are suppressed. */
export const SMALL_NUMBERS_MIN_MENTORS = 3;

const round1 = (n: number) => Math.round(n * 10) / 10;
const percent = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : null);

/** Aggregate counts for the baseline post (#230). Counts only: no ids leave this. */
export function summariseBaseline(rows: BaselineSession[]): Baseline {
  const by = (status: string) => rows.filter((r) => r.status === status).length;
  const expired = by("expired");
  const stillWaiting = by("requested");
  const leftRequested = rows.length - expired - stillWaiting;
  const completed = rows.filter((r) => r.status === "completed");
  const heldRows = completed.filter((r) => r.held === "held");
  const notHeld = completed.filter((r) => r.held === "not_held").length;

  const perPair = new Map<string, number>();
  const perMentor = new Map<string, number>();
  for (const r of heldRows) {
    const pair = `${r.mentorId}:${r.menteeId}`;
    perPair.set(pair, (perPair.get(pair) ?? 0) + 1);
    perMentor.set(r.mentorId, (perMentor.get(r.mentorId) ?? 0) + 1);
  }
  const mentorsWithRequests = new Set(rows.map((r) => r.mentorId)).size;
  const mentorsWith1PlusConfirmed = new Set(
    rows.filter((r) => r.status === "confirmed" || r.status === "completed").map((r) => r.mentorId)
  ).size;

  return {
    requests: rows.length,
    leftRequested,
    cancelled: by("cancelled"),
    expired,
    leftRequestedRate: percent(leftRequested, leftRequested + expired),
    stillWaiting,
    completed: completed.length,
    held: heldRows.length,
    notHeld,
    unknown: completed.length - heldRows.length - notHeld,
    outcomeResponseRate: percent(heldRows.length + notHeld, completed.length),
    pairsWith2PlusHeld: [...perPair.values()].filter((n) => n >= 2).length,
    mentorsWithRequests,
    mentorsWith1PlusConfirmed,
    activeMentors: perMentor.size,
    mentorsWith5PlusHeld: [...perMentor.values()].filter((n) => n >= 5).length,
    avgHeldPerActiveMentor: perMentor.size > 0 ? round1(heldRows.length / perMentor.size) : null,
    avgHeldPerPair: perPair.size > 0 ? round1(heldRows.length / perPair.size) : null,
    smallNumbers: mentorsWithRequests < SMALL_NUMBERS_MIN_MENTORS || perMentor.size < SMALL_NUMBERS_MIN_MENTORS,
  };
}

export const SUPPRESSED = `suppressed (fewer than ${SMALL_NUMBERS_MIN_MENTORS} mentors)`;

/**
 * The baseline as [label, value] rows for the published table (#230).
 *
 * Small-numbers rule: with fewer than 3 mentors, every figure except requests,
 * held and pairs with 2+ held is suppressed. Suppressing only "not held" and
 * "expired" isn't enough: either could be worked out by subtracting the other
 * printed counts (e.g. not held = completed − held − unknown).
 *
 * There's no "median time to respond" row: nothing records when a mentor
 * answered, and we don't print a number we can't measure.
 */
export function baselineTable(b: Baseline): [string, string][] {
  const pct = (n: number | null) => (n === null ? "n/a" : `${n}%`);
  const num = (n: number | null) => (n === null ? "n/a" : String(n));
  const always = new Set(["requests", "held", "pairsWith2PlusHeld"]);
  const rows: [keyof Baseline, string, string][] = [
    ["requests", "Requests", num(b.requests)],
    ["leftRequested", "Left requested (confirmed, completed, or cancelled by either side)", num(b.leftRequested)],
    ["cancelled", "Cancelled (by either side)", num(b.cancelled)],
    ["expired", "Expired unanswered", num(b.expired)],
    ["leftRequestedRate", "Left requested before expiring (÷ left requested + expired)", pct(b.leftRequestedRate)],
    ["stillWaiting", "Still waiting", num(b.stillWaiting)],
    ["completed", "Completed (time passed)", num(b.completed)],
    ["held", "Held", num(b.held)],
    ["notHeld", "Not held", num(b.notHeld)],
    ["unknown", "Unknown (nobody answered)", num(b.unknown)],
    ["outcomeResponseRate", "Outcome response rate ((held + not held) ÷ completed)", pct(b.outcomeResponseRate)],
    ["pairsWith2PlusHeld", "Pairs with 2+ held sessions", num(b.pairsWith2PlusHeld)],
    ["mentorsWith1PlusConfirmed", "Mentors with 1+ confirmed session", num(b.mentorsWith1PlusConfirmed)],
    ["activeMentors", "Mentors with 1+ held session", num(b.activeMentors)],
    ["mentorsWith5PlusHeld", "Mentors with 5+ held sessions", num(b.mentorsWith5PlusHeld)],
    ["avgHeldPerActiveMentor", "Avg held sessions per mentor with 1+ held", num(b.avgHeldPerActiveMentor)],
    ["avgHeldPerPair", "Avg held sessions per pair with 1+ held", num(b.avgHeldPerPair)],
  ];
  return rows.map(([key, label, value]) => [label, b.smallNumbers && !always.has(key) ? SUPPRESSED : value]);
}

/**
 * Reads an optional `--since=YYYY-MM-DD` from the script's arguments: the
 * baseline then covers sessions starting on or after that UTC date. Null when
 * absent; throws on anything that isn't a real calendar date.
 */
export function parseSinceArg(argv: string[]): Date | null {
  const arg = argv.find((a) => a.startsWith("--since"));
  if (arg === undefined) return null;
  const value = arg.startsWith("--since=") ? arg.slice("--since=".length) : "";
  const date = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`--since must be a date like --since=2026-11-01 (got "${arg}")`);
  }
  return date;
}

/**
 * How a past session reads in the pair history (#225), from the viewer's own
 * answer only: the other person's answer is private (ADR-0025) and never
 * shown, so a completed session the viewer didn't answer just reads "completed".
 */
export function historyLabel(status: string, myAnswer: boolean | null): string {
  if (status === "completed") {
    if (myAnswer === true) return "held";
    if (myAnswer === false) return "didn't happen";
    return "completed";
  }
  return status;
}

/** The first `max` characters of a note, on one line, for a preview. Empty notes give null. */
export function notePreview(content: string | null | undefined, max = 140): string | null {
  const text = (content ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
