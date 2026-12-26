import { createHash } from "node:crypto";

/** A mentor counts as active if they did something in this many days (#31, ADR-0029). */
export const ACTIVE_DAYS = 45;

export const PROFILE_PARTS = ["headline", "bio", "expertise", "availability"] as const;
export type ProfilePart = (typeof PROFILE_PARTS)[number];

type MentorProfile = {
  headline: string | null;
  bio: string | null;
  expertise: string[] | null;
  hasAvailability: boolean;
};

/**
 * What a mentor still has to add before a mentee can decide on them and book.
 * The one definition of "complete", used by Explore and the dashboard nudge.
 */
export function missingProfileParts(p: MentorProfile): ProfilePart[] {
  const has: Record<ProfilePart, boolean> = {
    headline: !!p.headline?.trim(),
    bio: !!p.bio?.trim(),
    expertise: !!p.expertise?.some((e) => e.trim()),
    availability: p.hasAvailability,
  };
  return PROFILE_PARTS.filter((part) => !has[part]);
}

type Orderable = MentorProfile & { id: string; available: boolean; active: boolean };

/** 0 active, 1 quiet, 2 paused (not taking new mentees), 3 incomplete profile. */
export function mentorGroup(m: Omit<Orderable, "id">): 0 | 1 | 2 | 3 {
  if (missingProfileParts(m).length > 0) return 3;
  if (!m.available) return 2;
  return m.active ? 0 : 1;
}

/**
 * Explore's order: by group, then a rotation that changes once a day (UTC) and
 * is the same for everyone, so requests spread and nobody can buy a place at
 * the top by re-saving their profile.
 */
export function orderMentors<T>(rows: T[], pick: (row: T) => Orderable, now = new Date()): T[] {
  const day = now.toISOString().slice(0, 10);
  return rows
    .map((row) => {
      const m = pick(row);
      return { row, group: mentorGroup(m), key: createHash("sha256").update(`${day}:${m.id}`).digest("hex") };
    })
    .sort((a, b) => a.group - b.group || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((r) => r.row);
}
