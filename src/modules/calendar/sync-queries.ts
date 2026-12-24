import { and, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { calendarConnections, calendarEventLinks, calendarOutbox } from "@/lib/db/schema";
import { CALENDAR_RECONNECT } from "@/lib/notifications";
import { createNotification } from "@/core/notifications/queries";

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Queue a reconcile for every calendar connection of the session's
 * participants (RFC-0012 §5) — broken ones too: their rows wait (claims skip
 * them) and run when the user reconnects, so a change made during the outage
 * isn't lost. Call inside the same transaction as the status
 * change, so a confirmation can't commit without its sync being recorded.
 * Re-queuing an existing pair resets it to "due now" — one row per pair, ever.
 * It never touches `locked_until`: a row being synced stays locked, and its
 * holder sees the re-queue when it finishes (ADR-0022, #194).
 * `exceptConnectionId` leaves one connection out (the one already in sync).
 */
export async function enqueueSessionSync(
  executor: Executor,
  session: { id: string; mentorId: string; menteeId: string },
  exceptConnectionId?: string
): Promise<number> {
  const connections = await executor
    .select({ id: calendarConnections.id })
    .from(calendarConnections)
    .where(
      and(
        inArray(calendarConnections.userId, [session.mentorId, session.menteeId]),
        exceptConnectionId ? ne(calendarConnections.id, exceptConnectionId) : undefined
      )
    );
  if (connections.length === 0) return 0;
  await executor
    .insert(calendarOutbox)
    .values(connections.map((c) => ({ id: crypto.randomUUID(), sessionId: session.id, connectionId: c.id })))
    .onConflictDoUpdate({
      target: [calendarOutbox.sessionId, calendarOutbox.connectionId],
      set: { attempts: 0, nextAttemptAt: sql`now()`, lastError: null },
    });
  return connections.length;
}

/**
 * Claim up to `limit` due rows for this worker. A row is claimable when it's
 * due and not locked (`locked_until` null or past); claiming sets
 * `locked_until` to now + lease. "Due" and "being worked" are separate columns
 * (ADR-0022), so re-queuing a row mid-sync can't make it claimable by a second
 * drain: the cron and an inline drain never call Google for the same pair at
 * once (#194). Rows that used up `maxAttempts` are parked and never claimed,
 * and rows of a connection that needs reconnecting wait until it's active.
 */
export async function claimDueOutbox(p: {
  limit: number;
  maxAttempts: number;
  leaseMs: number;
  now?: Date;
  sessionId?: string;
  connectionId?: string;
}) {
  // One clock: rows are queued with the database's now(), so "due" is judged by
  // it too. The app server's clock can lag the database's by milliseconds or
  // more (and has coarser precision), which made a just-queued row look not
  // yet due to the inline drain. `now` is only passed by tests.
  const now = p.now ?? sql`now()`;
  const leaseEnd = p.now ? new Date(p.now.getTime() + p.leaseMs) : sql`now() + ${p.leaseMs} * interval '1 millisecond'`;
  return db.transaction(async (tx) => {
    const due = await tx
      .select({ id: calendarOutbox.id })
      .from(calendarOutbox)
      .where(
        and(
          lte(calendarOutbox.nextAttemptAt, now),
          or(isNull(calendarOutbox.lockedUntil), lte(calendarOutbox.lockedUntil, now)),
          lt(calendarOutbox.attempts, p.maxAttempts),
          inArray(
            calendarOutbox.connectionId,
            db.select({ id: calendarConnections.id }).from(calendarConnections).where(eq(calendarConnections.status, "active"))
          ),
          p.sessionId ? eq(calendarOutbox.sessionId, p.sessionId) : undefined,
          p.connectionId ? eq(calendarOutbox.connectionId, p.connectionId) : undefined
        )
      )
      .orderBy(calendarOutbox.nextAttemptAt)
      .limit(p.limit)
      .for("update", { skipLocked: true });
    if (due.length === 0) return [];
    return tx
      .update(calendarOutbox)
      // next_attempt_at is truncated to milliseconds so the value read back into
      // a JS Date matches the stored one exactly: finishing compares them to
      // detect a re-queue. A re-queue writes now(), which is always later.
      .set({ lockedUntil: leaseEnd, nextAttemptAt: sql`date_trunc('milliseconds', ${calendarOutbox.nextAttemptAt})` })
      .where(inArray(calendarOutbox.id, due.map((d) => d.id)))
      .returning();
  });
}

/**
 * The claimed row, as long as nobody re-queued it while we worked: a status
 * change mid-sync resets `next_attempt_at`, and that newer request must survive
 * this drain's outcome.
 */
type Claimed = { id: string; nextAttemptAt: Date };
const stillOurs = (row: Claimed) => and(eq(calendarOutbox.id, row.id), eq(calendarOutbox.nextAttemptAt, row.nextAttemptAt));

/**
 * When the row was re-queued during the sync, this drain's outcome is stale:
 * drop the lock only, so the row runs again from the current state (ADR-0022).
 */
async function unlockIfRequeued(row: Claimed, applied: unknown[]) {
  if (applied.length > 0) return;
  await db.update(calendarOutbox).set({ lockedUntil: null }).where(eq(calendarOutbox.id, row.id));
}

/** Done: the pair is reconciled. */
export async function completeOutbox(row: Claimed) {
  const applied = await db.delete(calendarOutbox).where(stillOurs(row)).returning({ id: calendarOutbox.id });
  await unlockIfRequeued(row, applied);
}

/** Give a claimed row back without counting an attempt (its connection needs reconnecting). */
export async function releaseOutbox(row: Claimed, errorClass: string) {
  const applied = await db
    .update(calendarOutbox)
    .set({ nextAttemptAt: sql`now()`, lockedUntil: null, lastError: errorClass })
    .where(stillOurs(row))
    .returning({ id: calendarOutbox.id });
  await unlockIfRequeued(row, applied);
}

/** Failed: record the error class and when to try again (null = park it). */
export async function failOutbox(row: Claimed, p: { attempts: number; nextAttemptAt: Date | null; errorClass: string; maxAttempts: number }) {
  const applied = await db
    .update(calendarOutbox)
    .set({
      attempts: p.nextAttemptAt ? p.attempts : p.maxAttempts, // parked rows are never claimed again
      nextAttemptAt: p.nextAttemptAt ?? new Date(),
      lockedUntil: null,
      lastError: p.errorClass,
    })
    .where(stillOurs(row))
    .returning({ id: calendarOutbox.id });
  await unlockIfRequeued(row, applied);
}

export async function getEventLink(sessionId: string, connectionId: string) {
  const [link] = await db
    .select()
    .from(calendarEventLinks)
    .where(and(eq(calendarEventLinks.sessionId, sessionId), eq(calendarEventLinks.connectionId, connectionId)));
  return link ?? null;
}

export async function saveEventLink(p: { sessionId: string; connectionId: string; externalEventId: string; etag: string | null }) {
  await db
    .insert(calendarEventLinks)
    .values({ id: crypto.randomUUID(), ...p })
    .onConflictDoUpdate({
      target: [calendarEventLinks.sessionId, calendarEventLinks.connectionId],
      set: { externalEventId: p.externalEventId, etag: p.etag, lastSyncedAt: new Date() },
    });
}

export async function deleteEventLink(sessionId: string, connectionId: string) {
  await db
    .delete(calendarEventLinks)
    .where(and(eq(calendarEventLinks.sessionId, sessionId), eq(calendarEventLinks.connectionId, connectionId)));
}

/**
 * The grant stopped working (revoked, expired): stop syncing until reconnected,
 * and ask the user to reconnect — once, when the connection first breaks.
 */
export async function markConnectionError(connectionId: string, errorClass: string) {
  const [broken] = await db
    .update(calendarConnections)
    .set({ status: "error", lastError: errorClass, updatedAt: new Date() })
    .where(and(eq(calendarConnections.id, connectionId), eq(calendarConnections.status, "active")))
    .returning({ userId: calendarConnections.userId });
  if (!broken) return;
  await createNotification({
    userId: broken.userId,
    type: CALENDAR_RECONNECT,
    message: "Google Calendar disconnected. Reconnect so new and cancelled sessions keep updating.",
    resourceId: connectionId,
    priority: "action",
  });
}
