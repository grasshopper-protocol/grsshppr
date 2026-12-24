import { eq, or, and, desc, count, gt, lt, lte, ne, inArray, notInArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessions, users, sessionFeedback, sessionOutcomes, profiles, availability } from "@/lib/db/schema";
import { DELETED_USER } from "@/lib/account-deletion";
import { FEEDBACK_WINDOW_MS } from "@/lib/feedback-prompts";
import { SLOT_HOLDING_STATUSES, isOfferedSlot } from "@/lib/booking-dates";

export type BookSlotResult =
  | { ok: true; session: typeof sessions.$inferSelect }
  | { ok: false; reason: "not_offered" | "taken" };

/**
 * Book a slot, re-checking on the server what the booking form offered (#193):
 * the slot must be one of the mentor's offered slots (inside a window, at their
 * session length), and must not overlap a session that holds the mentor's time.
 *
 * Check and insert run under a per-mentor advisory lock, so two mentees booking
 * the same slot at once can't both succeed: the second sees the first's row.
 */
export async function bookSlot(data: {
  mentorId: string;
  menteeId: string;
  startsAt: Date;
  endsAt: Date;
}): Promise<BookSlotResult> {
  const windows = await db.select().from(availability).where(eq(availability.userId, data.mentorId));
  if (windows.length === 0) return { ok: false, reason: "not_offered" };
  // One timezone and session length per mentor, as the availability API reads them
  const { timezone, sessionDuration } = windows[0];
  if (!isOfferedSlot(data.startsAt, data.endsAt, windows, sessionDuration, timezone)) {
    return { ok: false, reason: "not_offered" };
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`booking:${data.mentorId}`}))`);
    const [clash] = await tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.mentorId, data.mentorId),
          inArray(sessions.status, [...SLOT_HOLDING_STATUSES]),
          lt(sessions.startsAt, data.endsAt),
          gt(sessions.endsAt, data.startsAt)
        )
      )
      .limit(1);
    if (clash) return { ok: false as const, reason: "taken" as const };

    const [session] = await tx
      .insert(sessions)
      .values({ id: crypto.randomUUID(), ...data })
      .returning();
    return { ok: true as const, session };
  });
}

export async function getSessionById(id: string) {
  const result = await db
    .select()
    .from(sessions)
    .where(eq(sessions.id, id))
    .limit(1);
  return result[0] ?? null;
}

export async function getSessionWithUsers(id: string) {
  const mentorAlias = db
    .select({ id: users.id, name: users.name, image: users.image })
    .from(users)
    .as("mentor");

  // ponytail: two joins to same table needs raw query or separate fetches — doing separate for clarity
  const session = await getSessionById(id);
  if (!session) return null;

  const [mentor] = await db
    .select({ id: users.id, name: users.name, image: users.image })
    .from(users)
    .where(eq(users.id, session.mentorId));

  const [mentee] = await db
    .select({ id: users.id, name: users.name, image: users.image })
    .from(users)
    .where(eq(users.id, session.menteeId));

  return { session, mentor, mentee };
}

export async function getSessionsForUser(userId: string) {
  const rows = await db
    .select()
    .from(sessions)
    .where(or(eq(sessions.mentorId, userId), eq(sessions.menteeId, userId)))
    .orderBy(desc(sessions.startsAt));

  // Fetch partner info for each session
  const enriched = await Promise.all(
    rows.map(async (s) => {
      const partnerId = s.mentorId === userId ? s.menteeId : s.mentorId;
      const [partner] = await db
        .select({ id: users.id, name: users.name, image: users.image })
        .from(users)
        .where(eq(users.id, partnerId));
      const role = s.mentorId === userId ? "mentor" : "mentee";

      // For mentee sessions, include mentor slug (rebook, reschedule)
      let mentorSlug: string | undefined;
      if (role === "mentee") {
        const [profile] = await db
          .select({ slug: profiles.slug })
          .from(profiles)
          .where(eq(profiles.userId, s.mentorId));
        mentorSlug = profile?.slug;
      }

      return { session: s, partner, role, mentorSlug };
    })
  );

  return enriched;
}

/** Active (requested or confirmed) session between a mentee and mentor */
export async function getActiveSessionBetween(menteeId: string, mentorId: string) {
  const result = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.menteeId, menteeId),
        eq(sessions.mentorId, mentorId),
        or(eq(sessions.status, "requested"), eq(sessions.status, "confirmed")),
        gt(sessions.startsAt, new Date())
      )
    )
    .orderBy(sessions.startsAt)
    .limit(1);
  return result[0] ?? null;
}

/**
 * A completed session that happened: someone said Yes or rated it, and nobody
 * said No. heldState() in src/lib/session-outcomes.ts is the same rule (#230,
 * ADR-0025). Sessions nobody answered for are not counted.
 */
export function isHeldSession(): SQL {
  return sql`(${sessions.status} = 'completed'
    and not exists (select 1 from ${sessionOutcomes} where ${sessionOutcomes.sessionId} = ${sessions.id} and ${sessionOutcomes.held} = false)
    and (exists (select 1 from ${sessionOutcomes} where ${sessionOutcomes.sessionId} = ${sessions.id} and ${sessionOutcomes.held} = true)
      or exists (select 1 from ${sessionFeedback} where ${sessionFeedback.sessionId} = ${sessions.id})))`;
}

/** Sessions a mentor has held, as shown on their public profile (#230). */
export async function getHeldSessionCount(userId: string) {
  const [row] = await db
    .select({ count: count() })
    .from(sessions)
    .where(and(eq(sessions.mentorId, userId), isHeldSession()));
  return row?.count ?? 0;
}

// Completed sessions in the feedback window that the user hasn't reviewed yet —
// the same window the emailed prompt uses (ADR-0018), so its link never dead-ends.
export async function getSessionsNeedingFeedback(userId: string) {
  const cutoff = new Date(Date.now() - FEEDBACK_WINDOW_MS);

  // Sessions the user already rated, or said didn't happen (#230)
  const [reviewed, answers] = await Promise.all([
    db
      .select({ sessionId: sessionFeedback.sessionId })
      .from(sessionFeedback)
      .where(eq(sessionFeedback.userId, userId)),
    db
      .select({ sessionId: sessionOutcomes.sessionId, held: sessionOutcomes.held })
      .from(sessionOutcomes)
      .where(eq(sessionOutcomes.userId, userId)),
  ]);
  const reviewedIds = [
    ...reviewed.map((r) => r.sessionId),
    ...answers.filter((a) => !a.held).map((a) => a.sessionId),
  ];
  const saidHeld = new Set(answers.filter((a) => a.held).map((a) => a.sessionId));

  const completed = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.status, "completed"),
        or(eq(sessions.mentorId, userId), eq(sessions.menteeId, userId)),
        gt(sessions.endsAt, cutoff),
        lte(sessions.endsAt, new Date()),
        ne(sessions.mentorId, DELETED_USER.id),
        ne(sessions.menteeId, DELETED_USER.id),
        reviewedIds.length > 0 ? notInArray(sessions.id, reviewedIds) : undefined
      )
    )
    .orderBy(desc(sessions.endsAt));

  // Enrich with partner info
  const enriched = await Promise.all(
    completed.map(async (s) => {
      const partnerId = s.mentorId === userId ? s.menteeId : s.mentorId;
      const [partner] = await db
        .select({ id: users.id, name: users.name, image: users.image })
        .from(users)
        .where(eq(users.id, partnerId));
      return { session: s, partner, saidHeld: saidHeld.has(s.id) };
    })
  );
  return enriched;
}

// Pass a transaction to change the status atomically with other writes
// (e.g. queueing calendar sync, RFC-0012 §5).
export async function updateSessionStatus(
  id: string,
  status: "confirmed" | "completed" | "cancelled",
  cancelReason?: string,
  executor: Pick<typeof db, "update"> = db
) {
  const [updated] = await executor
    .update(sessions)
    // A cancelled session's video call is over: drop the link (RFC-0012 §5).
    .set({ status, ...(status === "cancelled" ? { videoUrl: null, ...(cancelReason ? { cancelReason } : {}) } : {}) })
    .where(eq(sessions.id, id))
    .returning();
  return updated;
}

/** Distinct mentors a mentee has had at least one session with */
export async function getMentorsForMentee(menteeId: string) {
  const rows = await db
    .selectDistinctOn([sessions.mentorId], {
      mentorId: sessions.mentorId,
      name: users.name,
      image: users.image,
      slug: profiles.slug,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.mentorId, users.id))
    .leftJoin(profiles, eq(profiles.userId, sessions.mentorId))
    .where(and(eq(sessions.menteeId, menteeId), ne(sessions.mentorId, DELETED_USER.id)));
  return rows;
}

/**
 * When the mentee last met each mentor: the end of their latest held session
 * (isHeldSession(), #230). An upcoming session isn't a "last session" (#213:
 * it showed as "-2d ago"), and neither is one someone said didn't happen or
 * one nobody has answered for yet.
 */
export async function getLastSessionByMentor(menteeId: string, now = new Date()) {
  const rows = await db
    .selectDistinctOn([sessions.mentorId], {
      mentorId: sessions.mentorId,
      endsAt: sessions.endsAt,
    })
    .from(sessions)
    .where(
      and(
        eq(sessions.menteeId, menteeId),
        isHeldSession(),
        lte(sessions.endsAt, now)
      )
    )
    .orderBy(sessions.mentorId, desc(sessions.endsAt));

  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.mentorId] = r.endsAt.toISOString();
  }
  return map;
}

/** A participant's answer to "Did it happen?" (#230), or null if they haven't answered. */
export async function getMyOutcome(sessionId: string, userId: string) {
  const [row] = await db
    .select({ held: sessionOutcomes.held })
    .from(sessionOutcomes)
    .where(and(eq(sessionOutcomes.sessionId, sessionId), eq(sessionOutcomes.userId, userId)))
    .limit(1);
  return row?.held ?? null;
}

/** The rating a participant gave a session, or null if they haven't. */
export async function getMyFeedbackRating(sessionId: string, userId: string) {
  const [row] = await db
    .select({ rating: sessionFeedback.rating })
    .from(sessionFeedback)
    .where(and(eq(sessionFeedback.sessionId, sessionId), eq(sessionFeedback.userId, userId)))
    .limit(1);
  return row?.rating ?? null;
}
