/**
 * The calendar sync queue against a real Postgres (RFC-0012 §5): enqueue in
 * the status-change transaction, one row per pair, SKIP LOCKED claims with a
 * lock (ADR-0022), parking, cascades, and the account-deletion hook.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, calendarConnections, calendarOutbox, calendarEventLinks } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");
const q = await import("../src/modules/calendar/sync-queries.ts");
const { updateSessionStatus } = await import("../src/core/booking/queries.ts");
const { deleteProfile } = await import("../src/core/profiles/queries.ts");

const connection = (id, userId, status = "active") => ({
  id, userId, provider: "google", providerAccountId: `sub-${userId}`, accessTokenEnc: "x", refreshTokenEnc: "y",
  accessTokenExpiresAt: new Date(), scope: "s", status,
});
const outbox = () => db.select().from(calendarOutbox);

after(closeDb);

describe("calendar sync queue", () => {
  beforeEach(async () => {
    await resetDatabase(db, sql);
    await seedUsers(db, users, ["m", "e", "x"]);
    await db.insert(sessions).values(sessionRow("s1", "m", "e", "requested", -48));
  });

  it("queues nothing when no one has a connection", async () => {
    assert.equal(await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" }), 0);
    assert.equal((await outbox()).length, 0);
  });

  it("queues a row per connection, broken ones included, but claims only active ones", async () => {
    await db.insert(calendarConnections).values([connection("cm", "m"), connection("ce", "e", "error")]);
    assert.equal(await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" }), 2);
    const claimed = await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 60_000 });
    assert.deepEqual(claimed.map((r) => r.connectionId), ["cm"], "the broken connection's row waits for a reconnect");
  });

  it("re-queuing a pair keeps one row and resets it to due now", async () => {
    await db.insert(calendarConnections).values(connection("cm", "m"));
    await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    await db.update(calendarOutbox).set({ attempts: 3, lastError: "transient", nextAttemptAt: new Date(Date.now() + 9e6) });
    await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    const rows = await outbox();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].attempts, 0);
    assert.equal(rows[0].lastError, null);
    assert.ok(rows[0].nextAttemptAt.getTime() <= Date.now() + 1000);
  });

  it("commits the status change and the queue together — or neither", async () => {
    await db.insert(calendarConnections).values(connection("cm", "m"));
    await assert.rejects(
      db.transaction(async (tx) => {
        await updateSessionStatus("s1", { from: "requested", to: "confirmed" }, undefined, tx);
        await q.enqueueSessionSync(tx, { id: "s1", mentorId: "m", menteeId: "e" });
        throw new Error("boom");
      })
    );
    const [s] = await db.select().from(sessions).where(eq(sessions.id, "s1"));
    assert.equal(s.status, "requested");
    assert.equal((await outbox()).length, 0);

    await db.transaction(async (tx) => {
      await updateSessionStatus("s1", { from: "requested", to: "confirmed" }, undefined, tx);
      await q.enqueueSessionSync(tx, { id: "s1", mentorId: "m", menteeId: "e" });
    });
    assert.equal((await outbox()).length, 1);
  });

  it("never lets two workers claim the same row, and leases what they claim", async () => {
    await db.insert(calendarConnections).values([connection("cm", "m"), connection("ce", "e"), connection("cx", "x")]);
    for (let i = 2; i <= 6; i++) await db.insert(sessions).values(sessionRow(`s${i}`, "m", "e", "confirmed", -48));
    for (let i = 1; i <= 6; i++) await q.enqueueSessionSync(db, { id: `s${i}`, mentorId: "m", menteeId: "e" });
    const claim = () => q.claimDueOutbox({ limit: 7, maxAttempts: 5, leaseMs: 60_000 });
    const [a, b] = await Promise.all([claim(), claim()]);
    const ids = [...a, ...b].map((r) => r.id);
    assert.equal(ids.length, 12, "all 12 due rows claimed once");
    assert.equal(new Set(ids).size, 12, "no row claimed twice");
    assert.equal((await claim()).length, 0, "leased rows aren't due again");
  });

  // #194 / ADR-0022: "due" and "being worked" are separate, so a re-queue mid-sync
  // can't hand the same pair to a second drain, and the re-queued work still runs.
  describe("a re-queue while a row is being synced (#194)", () => {
    const enqueue = () => q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    const claim = () => q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 60_000 });
    beforeEach(async () => {
      await db.insert(calendarConnections).values(connection("cm", "m"));
      await enqueue();
    });

    it("keeps the row locked, so a second drain can't claim it", async () => {
      const [held] = await claim();
      assert.ok(held, "first drain claims the row");
      await enqueue(); // e.g. the session is cancelled while its create is in flight
      assert.equal((await claim()).length, 0, "the re-queued row stays with the drain holding it");
    });

    it("the holder doesn't delete re-queued work: it unlocks, and the row runs again", async () => {
      const [held] = await claim();
      await enqueue();
      await q.completeOutbox(held);
      const [row] = await outbox();
      assert.ok(row, "the newer request survives");
      assert.equal(row.lockedUntil, null);
      const [again] = await claim();
      assert.equal(again?.id, held.id, "and is claimable straight away");
    });

    it("a failure or release after a re-queue also just unlocks", async () => {
      const [held] = await claim();
      await enqueue();
      await q.failOutbox(held, { attempts: 1, nextAttemptAt: new Date(Date.now() + 9e6), errorClass: "transient", maxAttempts: 5 });
      let [row] = await outbox();
      assert.equal(row.attempts, 0, "the failure isn't recorded against the newer request");
      assert.equal(row.lockedUntil, null);

      const [held2] = await claim();
      await enqueue();
      await q.releaseOutbox(held2, "auth");
      [row] = await outbox();
      assert.equal(row.lastError, null);
      assert.equal(row.lockedUntil, null);
      assert.equal((await claim()).length, 1);
    });

    it("without a re-queue, finishing deletes the row and failing unlocks it for later", async () => {
      const [held] = await claim();
      await q.failOutbox(held, { attempts: 1, nextAttemptAt: new Date(Date.now() - 1000), errorClass: "transient", maxAttempts: 5 });
      const [row] = await outbox();
      assert.equal(row.attempts, 1);
      assert.equal(row.lockedUntil, null);
      const [retry] = await claim();
      await q.completeOutbox(retry);
      assert.equal((await outbox()).length, 0);
    });

    it("a crashed drain's lock expires, and the row is claimed again", async () => {
      await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 60_000 });
      const later = new Date(Date.now() + 61_000);
      assert.equal((await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 60_000, now: later })).length, 1);
    });
  });

  it("parks a row after its attempts are used up, and completes by deleting", async () => {
    await db.insert(calendarConnections).values([connection("cm", "m"), connection("ce", "e")]);
    await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    const [first, second] = await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 0 });
    await q.failOutbox(first, { attempts: 1, nextAttemptAt: null, errorClass: "permanent", maxAttempts: 5 });
    await q.completeOutbox(second);
    const rows = await outbox();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].lastError, "permanent");
    assert.equal((await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 0, now: new Date(Date.now() + 1e9) })).length, 0, "parked");
  });

  it("claims only one session's rows when asked (the inline drain)", async () => {
    await db.insert(calendarConnections).values(connection("cm", "m"));
    await db.insert(sessions).values(sessionRow("s2", "m", "e", "confirmed", -48));
    await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    await q.enqueueSessionSync(db, { id: "s2", mentorId: "m", menteeId: "e" });
    const claimed = await q.claimDueOutbox({ limit: 10, maxAttempts: 5, leaseMs: 60_000, sessionId: "s2" });
    assert.deepEqual(claimed.map((r) => r.sessionId), ["s2"]);
  });

  it("keeps one event link per pair, and cascades when a connection goes", async () => {
    await db.insert(calendarConnections).values(connection("cm", "m"));
    await q.saveEventLink({ sessionId: "s1", connectionId: "cm", externalEventId: "ev1", etag: "1" });
    await q.saveEventLink({ sessionId: "s1", connectionId: "cm", externalEventId: "ev1", etag: "2" });
    assert.equal((await q.getEventLink("s1", "cm")).etag, "2");
    await q.enqueueSessionSync(db, { id: "s1", mentorId: "m", menteeId: "e" });
    await db.delete(calendarConnections).where(eq(calendarConnections.id, "cm"));
    assert.equal((await db.select().from(calendarEventLinks)).length, 0);
    assert.equal((await outbox()).length, 0);
  });

  it("marks a connection as errored", async () => {
    await db.insert(calendarConnections).values(connection("cm", "m"));
    await q.markConnectionError("cm", "auth");
    const [c] = await db.select().from(calendarConnections);
    assert.deepEqual([c.status, c.lastError], ["error", "auth"]);
  });

  it("queues removal from the partner's calendar when an account is deleted", async () => {
    await db.update(sessions).set({ status: "confirmed" }).where(eq(sessions.id, "s1"));
    await db.insert(calendarConnections).values([connection("cm", "m"), connection("ce", "e")]);
    await deleteProfile("m", {
      onSessionsCancelled: async (tx, cancelled) => {
        for (const s of cancelled) await q.enqueueSessionSync(tx, s);
      },
    });
    const [s] = await db.select().from(sessions).where(eq(sessions.id, "s1"));
    assert.equal(s.status, "cancelled");
    assert.deepEqual((await outbox()).map((r) => r.connectionId), ["ce"], "partner's queued; leaver's cascaded away");
  });
});
