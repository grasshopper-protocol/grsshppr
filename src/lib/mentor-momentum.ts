/**
 * How long since a mentee last met a mentor, for the goals list (#258).
 *
 * Pure: the caller passes `now`, so rendering never reads the clock. Amber
 * after 14 days, a "Book a follow-up" link after 21.
 */
const DAY_MS = 1000 * 60 * 60 * 24;
export const STALE_AFTER_DAYS = 14;
export const REBOOK_AFTER_DAYS = 21;

export type MentorMomentum = { daysAgo: number | null; isStale: boolean; needsRebook: boolean };

export function mentorMomentum(lastSession: string | undefined, now: number | null): MentorMomentum {
  if (!lastSession || now === null) return { daysAgo: null, isStale: false, needsRebook: false };
  const daysAgo = Math.floor((now - new Date(lastSession).getTime()) / DAY_MS);
  return { daysAgo, isStale: daysAgo > STALE_AFTER_DAYS, needsRebook: daysAgo > REBOOK_AFTER_DAYS };
}
