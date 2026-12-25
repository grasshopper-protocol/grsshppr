import { and, eq, gte, inArray, isNotNull, lt, gt, or, sql, type SQL, type AnyColumn } from "drizzle-orm";
import { db } from "@/lib/db";
import { blocks, profiles, reports, sessions, users } from "@/lib/db/schema";
import { updateSessionStatus } from "@/core/booking/queries";
import { enqueueSessionSync } from "@/modules/calendar/sync-queries";
import { isDeletedUser } from "@/lib/account-deletion";
import {
  isOverReportLimit,
  reportRetentionCutoff,
  reportWindowStart,
  type ReportReason,
} from "@/lib/safety";

/**
 * Report, block and hide (#231, RFC-0018, ADR-0027). Blocks are silent and
 * apply both ways; reports are read only by the operator; a hidden person's
 * profile is gone for everyone but them, and they can't book.
 */

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type CancelledSession = { id: string; mentorId: string; menteeId: string; startsAt: Date; endsAt: Date };

/** SQL: true when `viewerId` and the user in `userColumn` have blocked each other, either way. */
export function blockedWith(viewerId: string, userColumn: AnyColumn): SQL {
  return sql`exists (select 1 from ${blocks} where (${blocks.blockerId} = ${viewerId} and ${blocks.blockedId} = ${userColumn}) or (${blocks.blockerId} = ${userColumn} and ${blocks.blockedId} = ${viewerId}))`;
}

export async function isBlockedEitherWay(a: string, b: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ blockerId: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))
      )
    )
    .limit(1);
  return !!row;
}

export async function isHidden(userId: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ hiddenAt: profiles.hiddenAt })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return !!row?.hiddenAt;
}

/** Open requests and upcoming confirmed sessions between two people. */
function upcomingBetween(a: string, b: string, now: Date) {
  return and(
    or(
      and(eq(sessions.mentorId, a), eq(sessions.menteeId, b)),
      and(eq(sessions.mentorId, b), eq(sessions.menteeId, a))
    ),
    inArray(sessions.status, ["requested", "confirmed"]),
    gt(sessions.startsAt, now)
  );
}

/** Same, for every session someone is in. */
function upcomingFor(userId: string, now: Date) {
  return and(
    or(eq(sessions.mentorId, userId), eq(sessions.menteeId, userId)),
    inArray(sessions.status, ["requested", "confirmed"]),
    gt(sessions.startsAt, now)
  );
}

/**
 * Cancels each session, guarded on its current status so a racing change
 * wins, and queues its calendar sync in the same transaction (RFC-0012 §5).
 * Returns the ones actually cancelled, for the caller's emails after commit.
 */
async function cancelSessions(tx: Executor, rows: (CancelledSession & { status: "requested" | "confirmed" | string })[]) {
  const cancelled: CancelledSession[] = [];
  for (const s of rows) {
    if (s.status !== "requested" && s.status !== "confirmed") continue;
    const row = await updateSessionStatus(s.id, { from: s.status, to: "cancelled" }, undefined, tx);
    if (!row) continue;
    await enqueueSessionSync(tx, s);
    cancelled.push({ id: s.id, mentorId: s.mentorId, menteeId: s.menteeId, startsAt: s.startsAt, endsAt: s.endsAt });
  }
  return cancelled;
}

const sessionFields = {
  id: sessions.id,
  mentorId: sessions.mentorId,
  menteeId: sessions.menteeId,
  status: sessions.status,
  startsAt: sessions.startsAt,
  endsAt: sessions.endsAt,
};

export type BlockResult =
  | { ok: true; cancelled: CancelledSession[] }
  | { ok: false; reason: "self" | "not-found" };

/**
 * Blocks `blockedId` for `blockerId`: neither can book or see the other from
 * now on, and their open requests and upcoming sessions are cancelled with no
 * reason given (RFC-0018 §2). Blocking twice is a no-op. Past sessions,
 * notes and feedback stay.
 */
export async function blockUser(blockerId: string, blockedId: string, now = new Date()): Promise<BlockResult> {
  if (blockerId === blockedId) return { ok: false, reason: "self" };
  if (isDeletedUser(blockedId)) return { ok: false, reason: "not-found" };

  return db.transaction(async (tx) => {
    const [target] = await tx.select({ id: users.id }).from(users).where(eq(users.id, blockedId));
    if (!target) return { ok: false as const, reason: "not-found" as const };

    // The booking locks for both people, in a fixed order: a booking between
    // them either commits first (and is cancelled below) or sees this block.
    for (const id of [blockerId, blockedId].sort()) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`booking:${id}`}))`);
    }
    await tx.insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing();
    const rows = await tx.select(sessionFields).from(sessions).where(upcomingBetween(blockerId, blockedId, now));
    return { ok: true as const, cancelled: await cancelSessions(tx, rows) };
  });
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  await db.delete(blocks).where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
}

/** The people `blockerId` has blocked, newest first, for Settings. */
export async function listBlocked(blockerId: string) {
  return db
    .select({ userId: users.id, name: users.name, image: users.image, blockedAt: blocks.createdAt })
    .from(blocks)
    .innerJoin(users, eq(blocks.blockedId, users.id))
    .where(eq(blocks.blockerId, blockerId))
    .orderBy(sql`${blocks.createdAt} desc`);
}

export type ReportInput = {
  reporterId: string;
  reportedId: string;
  sessionId?: string;
  reason: ReportReason;
  details?: string;
};

export type ReportResult =
  | { ok: true; id: string; sessionId: string | null }
  | { ok: false; reason: "self" | "not-found" | "limit" };

/**
 * Stores a report. The per-reporter limit is counted and the row written under
 * one lock, so parallel submissions can't slip past it. A session is kept only
 * when it's one the two people share; otherwise it's dropped, not trusted.
 */
export async function createReport(input: ReportInput, now = new Date()): Promise<ReportResult> {
  const { reporterId, reportedId } = input;
  if (reporterId === reportedId) return { ok: false, reason: "self" };
  if (isDeletedUser(reportedId)) return { ok: false, reason: "not-found" };

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`report:${reporterId}`}))`);

    const [target] = await tx.select({ id: users.id }).from(users).where(eq(users.id, reportedId));
    if (!target) return { ok: false as const, reason: "not-found" as const };

    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(reports)
      .where(and(eq(reports.reporterId, reporterId), gte(reports.createdAt, reportWindowStart(now))));
    if (isOverReportLimit(n)) return { ok: false as const, reason: "limit" as const };

    let sessionId: string | null = null;
    if (input.sessionId) {
      const [shared] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(
            eq(sessions.id, input.sessionId),
            or(
              and(eq(sessions.mentorId, reporterId), eq(sessions.menteeId, reportedId)),
              and(eq(sessions.mentorId, reportedId), eq(sessions.menteeId, reporterId))
            )
          )
        );
      sessionId = shared?.id ?? null;
    }

    const id = crypto.randomUUID();
    await tx.insert(reports).values({
      id,
      reporterId,
      reportedId,
      sessionId,
      reason: input.reason,
      details: input.details?.trim() || null,
      createdAt: now,
    });
    return { ok: true as const, id, sessionId };
  });
}

/** Deletes reports resolved more than 12 months ago (RFC-0018 §5). Open ones stay. */
export async function deleteExpiredReports(now = new Date()): Promise<number> {
  const deleted = await db
    .delete(reports)
    .where(and(isNotNull(reports.resolvedAt), lt(reports.resolvedAt, reportRetentionCutoff(now))))
    .returning({ id: reports.id });
  return deleted.length;
}

export type HideResult =
  | { ok: true; userId: string; cancelled: CancelledSession[]; reportActioned: boolean }
  | { ok: false; reason: "not-found" | "report-not-found" };

/**
 * Pauses a person (operator only, via scripts/ops-hide.ts): as a mentor
 * they can't be found or booked, as a mentee they can't book. Upcoming
 * sessions stay unless `cancelUpcoming` (RFC-0018 §3). With `reportId`, that
 * report is marked actioned with the note.
 */
export async function hideUser(
  slug: string,
  { cancelUpcoming = false, note, reportId }: { cancelUpcoming?: boolean; note?: string; reportId?: string } = {},
  now = new Date()
): Promise<HideResult> {
  return db.transaction(async (tx) => {
    const [profile] = await tx.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.slug, slug));
    if (!profile) return { ok: false as const, reason: "not-found" as const };

    let reportActioned = false;
    if (reportId) {
      const [report] = await tx
        .update(reports)
        .set({ status: "actioned", resolvedAt: now, ...(note ? { resolutionNote: note } : {}) })
        .where(eq(reports.id, reportId))
        .returning({ id: reports.id });
      if (!report) return { ok: false as const, reason: "report-not-found" as const };
      reportActioned = true;
    }

    await tx.update(profiles).set({ hiddenAt: now }).where(eq(profiles.userId, profile.userId));

    const cancelled = cancelUpcoming
      ? await cancelSessions(tx, await tx.select(sessionFields).from(sessions).where(upcomingFor(profile.userId, now)))
      : [];
    return { ok: true as const, userId: profile.userId, cancelled, reportActioned };
  });
}

export async function unhideUser(slug: string): Promise<{ ok: boolean }> {
  const updated = await db
    .update(profiles)
    .set({ hiddenAt: null })
    .where(eq(profiles.slug, slug))
    .returning({ id: profiles.id });
  return { ok: updated.length > 0 };
}
