import { eq, or, and, desc, count, gt, lt, lte, ne, inArray, notInArray, sql, isNull, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessions, users, sessionFeedback, sessionOutcomes, profiles, availability, blocks, notes, sessionGoals, goals } from "@/lib/db/schema";
import { DELETED_USER, isDeletedUser } from "@/lib/account-deletion";
import { FEEDBACK_WINDOW_MS } from "@/lib/feedback-prompts";
import { SLOT_HOLDING_STATUSES, isOfferedSlot } from "@/lib/booking-dates";
import { historyLabel, notePreview } from "@/lib/session-outcomes";

export type BookSlotResult =
  | { ok: true; session: typeof sessions.$inferSelect }
  | { ok: false; reason: "not_offered" | "taken" | "blocked" };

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
    // Checked under the same lock blockUser() takes, so a block and a booking
    // can't cross: one of them sees the other (RFC-0018 §2)
    const [blocked] = await tx
      .select({ blockerId: blocks.blockerId })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerId, data.mentorId), eq(blocks.blockedId, data.menteeId)),
          and(eq(blocks.blockerId, data.menteeId), eq(blocks.blockedId, data.mentorId))
        )
      )
      .limit(1);
    if (blocked) return { ok: false as const, reason: "blocked" as const };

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

/**
 * One person's own view of "held" (#230): a completed session that person said
 * Yes to or rated, and didn't say No to. The other person's answer is ignored,
 * so nobody can read their partner's private answer off a count they can see.
 * publicHeld() in src/lib/session-outcomes.ts is this rule for the mentor.
 */
function isHeldBy(person: typeof sessions.mentorId | typeof sessions.menteeId | string): SQL {
  return sql`(${sessions.status} = 'completed'
    and not exists (select 1 from ${sessionOutcomes} where ${sessionOutcomes.sessionId} = ${sessions.id} and ${sessionOutcomes.userId} = ${person} and ${sessionOutcomes.held} = false)
    and (exists (select 1 from ${sessionOutcomes} where ${sessionOutcomes.sessionId} = ${sessions.id} and ${sessionOutcomes.userId} = ${person} and ${sessionOutcomes.held} = true)
      or exists (select 1 from ${sessionFeedback} where ${sessionFeedback.sessionId} = ${sessions.id} and ${sessionFeedback.userId} = ${person})))`;
}

/** The mentor's public count and their own dashboard: the mentor's answers only. */
export function isPublicHeldSession(): SQL {
  return isHeldBy(sessions.mentorId);
}

/** The mentee's own dashboard count: the mentee's answers only. */
export function isHeldByMentee(): SQL {
  return isHeldBy(sessions.menteeId);
}

/**
 * Held sessions per mentor for one mentee (#289): the rings on the mentee's
 * "Your mentors" rows. The mentee's own answers only, like their dashboard.
 */
export async function getHeldCountsByMentor(menteeId: string): Promise<Record<string, number>> {
  const rows = await db
    .select({ mentorId: sessions.mentorId, count: count() })
    .from(sessions)
    .where(and(eq(sessions.menteeId, menteeId), isHeldByMentee()))
    .groupBy(sessions.mentorId);
  return Object.fromEntries(rows.map((r) => [r.mentorId, r.count]));
}

/** "N sessions held" on a mentor's public profile: the mentor's own answers only (#230). */
export async function getPublicHeldSessionCount(mentorId: string) {
  const [row] = await db
    .select({ count: count() })
    .from(sessions)
    .where(and(eq(sessions.mentorId, mentorId), isPublicHeldSession()));
  return row?.count ?? 0;
}

/**
 * The same public count for many mentors at once, for Explore's cards (#289).
 * Mentors with no held sessions are left out; callers treat a miss as 0.
 */
export async function getPublicHeldSessionCounts(mentorIds: string[]): Promise<Map<string, number>> {
  if (mentorIds.length === 0) return new Map();
  const rows = await db
    .select({ mentorId: sessions.mentorId, count: count() })
    .from(sessions)
    .where(and(inArray(sessions.mentorId, mentorIds), isPublicHeldSession()))
    .groupBy(sessions.mentorId);
  return new Map(rows.map((r) => [r.mentorId, r.count]));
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

type SessionStatus = (typeof sessions.$inferSelect)["status"];

/**
 * Move a session from one status to another. The update only applies while
 * the session is still in `from`, so a change that raced another one (a
 * confirm against the expiry job, two tabs, two clicks) loses cleanly instead
 * of overwriting it: the caller gets undefined back and should tell the user
 * the request already changed (#230).
 *
 * Pass a transaction to change the status atomically with other writes
 * (e.g. queueing calendar sync, RFC-0012 §5).
 */
export async function updateSessionStatus(
  id: string,
  { from, to }: { from: SessionStatus; to: "confirmed" | "completed" | "cancelled" },
  cancelReason?: string,
  executor: Pick<typeof db, "update"> = db
) {
  const [updated] = await executor
    .update(sessions)
    .set({
      status: to,
      // A cancelled session's video call is over: drop the link (RFC-0012 §5).
      ...(to === "cancelled" ? { videoUrl: null, ...(cancelReason ? { cancelReason } : {}) } : {}),
      // Confirming uses the mentor's own video link, if they have one and the
      // session has none yet (ADR-0026). Calendar sync then skips Google Meet.
      ...(to === "confirmed"
        ? {
            videoUrl: sql`coalesce(${sessions.videoUrl}, (select ${profiles.videoUrl} from ${profiles} where ${profiles.userId} = ${sessions.mentorId}))`,
          }
        : {}),
    })
    .where(and(eq(sessions.id, id), eq(sessions.status, from)))
    .returning();
  return updated;
}

/**
 * A mentor set or changed their own video link (ADR-0026): put it on their
 * upcoming confirmed sessions that have no link yet, or that carry the link
 * they had before. A session with another link (a Google Meet) keeps it, so a
 * link someone was already sent never disappears. Returns the sessions it
 * changed, so their calendar events can be re-synced.
 */
export async function applyMentorVideoLink(
  executor: Pick<typeof db, "update">,
  mentorId: string,
  { previous, next }: { previous: string | null; next: string },
  now: Date = new Date()
) {
  if (previous === next) return [];
  return executor
    .update(sessions)
    .set({ videoUrl: next })
    .where(
      and(
        eq(sessions.mentorId, mentorId),
        eq(sessions.status, "confirmed"),
        gt(sessions.startsAt, now),
        previous ? or(isNull(sessions.videoUrl), eq(sessions.videoUrl, previous)) : isNull(sessions.videoUrl)
      )
    )
    .returning({ id: sessions.id, mentorId: sessions.mentorId, menteeId: sessions.menteeId });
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
 * When the mentee last met each mentor: the end of their latest session that
 * has ended (#213: an upcoming one showed as "-2d ago") and that the mentee
 * didn't say didn't happen (#230). Unanswered sessions still count, so the
 * label isn't empty for most pairs; the mentor's answer is ignored, so it
 * can't leak to the mentee.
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
        or(eq(sessions.status, "completed"), eq(sessions.status, "confirmed")),
        sql`not exists (select 1 from ${sessionOutcomes} where ${sessionOutcomes.sessionId} = ${sessions.id} and ${sessionOutcomes.userId} = ${sessions.menteeId} and ${sessionOutcomes.held} = false)`,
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

export type PairHistoryItem = {
  id: string;
  startsAt: Date;
  label: string;
  goals: string[];
  notePreview: string | null;
};

/**
 * The other sessions between `viewerId` and `partnerId`, either way round,
 * newest first (#225). Only what both of them can already open: dates,
 * status, linked goals and shared notes. The label uses the viewer's own
 * "did it happen?" answer only. Empty when the partner is the "Deleted user"
 * placeholder, which stands for every deleted account (ADR-0016).
 */
export async function getSessionsBetween(
  viewerId: string,
  partnerId: string,
  { exceptId, limit = 10 }: { exceptId?: string; limit?: number } = {}
): Promise<{ items: PairHistoryItem[]; total: number; held: number }> {
  if (isDeletedUser(partnerId) || isDeletedUser(viewerId) || viewerId === partnerId) return { items: [], total: 0, held: 0 };

  const pair = and(
    or(
      and(eq(sessions.mentorId, viewerId), eq(sessions.menteeId, partnerId)),
      and(eq(sessions.mentorId, partnerId), eq(sessions.menteeId, viewerId))
    ),
    exceptId ? ne(sessions.id, exceptId) : undefined
  );

  const [{ total }] = await db.select({ total: count() }).from(sessions).where(pair);
  if (total === 0) return { items: [], total: 0, held: 0 };
  // The pair's rings (#289): held by the viewer's own answers, like the labels below
  const [{ held }] = await db.select({ held: count() }).from(sessions).where(and(pair, isHeldBy(viewerId)));

  const rows = await db
    .select({
      id: sessions.id,
      startsAt: sessions.startsAt,
      status: sessions.status,
      myAnswer: sessionOutcomes.held,
    })
    .from(sessions)
    .leftJoin(sessionOutcomes, and(eq(sessionOutcomes.sessionId, sessions.id), eq(sessionOutcomes.userId, viewerId)))
    .where(pair)
    .orderBy(desc(sessions.startsAt))
    .limit(limit);

  const ids = rows.map((r) => r.id);
  const [linked, noteRows] = ids.length
    ? await Promise.all([
        db
          .select({ sessionId: sessionGoals.sessionId, title: goals.title })
          .from(sessionGoals)
          .innerJoin(goals, eq(goals.id, sessionGoals.goalId))
          .where(inArray(sessionGoals.sessionId, ids)),
        // Fetched apart, newest first: nothing stops a session having two note rows
        db
          .select({ sessionId: notes.sessionId, content: notes.content })
          .from(notes)
          .where(inArray(notes.sessionId, ids))
          .orderBy(desc(notes.updatedAt)),
      ])
    : [[], []];

  return {
    total,
    held,
    items: rows.map((r) => ({
      id: r.id,
      startsAt: r.startsAt,
      label: historyLabel(r.status, r.myAnswer ?? null),
      goals: linked.filter((g) => g.sessionId === r.id).map((g) => g.title),
      notePreview: notePreview(noteRows.find((n) => n.sessionId === r.id)?.content),
    })),
  };
}
