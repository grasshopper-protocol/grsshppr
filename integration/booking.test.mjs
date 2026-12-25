/**
 * Booking against a real Postgres (#193): the server re-checks the slot, and
 * two mentees booking the same slot at once can't both get it.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, availability, sessionOutcomes, sessionFeedback } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");
const { bookSlot, getLastSessionByMentor } = await import("../src/core/booking/queries.ts");

// Every day 09:00–17:00 UTC, 30-minute sessions
const WINDOWS = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
  id: `w${d}`, userId: "mentor", dayOfWeek: d, startTime: "09:00", endTime: "17:00", timezone: "UTC", sessionDuration: 30,
}));

/** A 30-minute slot at 10:00 UTC, `days` days from now. */
const slot = (days, hour = 10, minutes = 30) => {
  const startsAt = new Date();
  startsAt.setUTCDate(startsAt.getUTCDate() + days);
  startsAt.setUTCHours(hour, 0, 0, 0);
  return { startsAt, endsAt: new Date(startsAt.getTime() + minutes * 60_000) };
};

after(() => closeDb());

beforeEach(async () => {
  await resetDatabase(db, sql);
  await seedUsers(db, users, ["mentor", "a", "b", "c"]);
  await db.insert(availability).values(WINDOWS);
});

describe("bookSlot", () => {
  it("books an offered, free slot", async () => {
    const r = await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3) });
    assert.equal(r.ok, true);
    assert.equal(r.session.status, "requested");
  });

  it("refuses a time outside the mentor's hours, or at the wrong length", async () => {
    assert.deepEqual(await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3, 20) }), { ok: false, reason: "not_offered" });
    assert.deepEqual(await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3, 10, 60) }), { ok: false, reason: "not_offered" });
  });

  it("refuses a mentor with no availability at all", async () => {
    await db.delete(availability).where(eq(availability.userId, "mentor"));
    assert.deepEqual(await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3) }), { ok: false, reason: "not_offered" });
  });

  it("refuses a slot a requested or confirmed session already holds", async () => {
    await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3) });
    assert.deepEqual(await bookSlot({ mentorId: "mentor", menteeId: "b", ...slot(3) }), { ok: false, reason: "taken" });
  });

  it("frees the slot when the session is cancelled", async () => {
    const first = await bookSlot({ mentorId: "mentor", menteeId: "a", ...slot(3) });
    await db.update(sessions).set({ status: "cancelled" }).where(eq(sessions.id, first.session.id));
    assert.equal((await bookSlot({ mentorId: "mentor", menteeId: "b", ...slot(3) })).ok, true);
  });

  it("waits for a booking in progress, then sees it (deterministic race)", async () => {
    // Another booking holds the mentor's lock and has inserted, but not committed yet
    let release;
    const held = new Promise((r) => (release = r));
    let locked;
    const isLocked = new Promise((r) => (locked = r));
    const other = db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"booking:mentor"}))`);
      await tx.insert(sessions).values({ id: "in-flight", mentorId: "mentor", menteeId: "a", ...slot(3) });
      locked();
      await held;
    });
    await isLocked;
    const attempt = bookSlot({ mentorId: "mentor", menteeId: "b", ...slot(3) });
    await new Promise((r) => setTimeout(r, 200)); // without the lock, the attempt would already be done
    release();
    await other;
    assert.deepEqual(await attempt, { ok: false, reason: "taken" });
  });

  it("gives a slot to exactly one of three mentees booking it at the same moment", async () => {
    const results = await Promise.all(
      ["a", "b", "c"].map((menteeId) => bookSlot({ mentorId: "mentor", menteeId, ...slot(3) }))
    );
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(results.filter((r) => !r.ok && r.reason === "taken").length, 2);
    assert.equal((await db.select().from(sessions)).length, 1);
  });
});

describe("getLastSessionByMentor (#213)", () => {
  const at = (hoursFromNow) => new Date(Date.now() + hoursFromNow * 3_600_000);
  const add = (id, status, startHours) =>
    db.insert(sessions).values({ id, mentorId: "mentor", menteeId: "a", status, startsAt: at(startHours), endsAt: at(startHours + 0.5) });

  it("ignores a confirmed session that hasn't happened yet", async () => {
    await add("future", "confirmed", 48);
    assert.deepEqual(await getLastSessionByMentor("a"), {});
  });

  it("returns the latest held session, not a later upcoming one", async () => {
    await add("old", "completed", -24 * 10);
    await add("recent", "completed", -24 * 2);
    await add("future", "confirmed", 48);
    await db.insert(sessionFeedback).values({ id: "f-old", sessionId: "old", userId: "a", rating: 4 });
    await db.insert(sessionOutcomes).values({ id: "o-recent", sessionId: "recent", userId: "a", held: true });
    const [recent] = await db.select().from(sessions).where(eq(sessions.id, "recent"));
    assert.deepEqual(await getLastSessionByMentor("a"), { mentor: recent.endsAt.toISOString() });
  });

  it("skips a session the mentee said didn't happen, but keeps unanswered ones (#230)", async () => {
    await add("older", "completed", -24 * 10);
    await add("silent", "completed", -24 * 3);
    await add("no-show", "completed", -24 * 2);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "no-show", userId: "mentor", held: true },
      { id: "o2", sessionId: "no-show", userId: "a", held: false },
    ]);
    const [silent] = await db.select().from(sessions).where(eq(sessions.id, "silent"));
    assert.deepEqual(await getLastSessionByMentor("a"), { mentor: silent.endsAt.toISOString() });
  });

  it("ignores the mentor's answer, so it can't leak to the mentee (#230)", async () => {
    await add("older", "completed", -24 * 10);
    await add("mentor-said-no", "completed", -24 * 2);
    await db.insert(sessionOutcomes).values({ id: "o1", sessionId: "mentor-said-no", userId: "mentor", held: false });
    const [latest] = await db.select().from(sessions).where(eq(sessions.id, "mentor-said-no"));
    assert.deepEqual(await getLastSessionByMentor("a"), { mentor: latest.endsAt.toISOString() });
  });

  it("counts a confirmed session that has just ended", async () => {
    await add("just-ended", "confirmed", -2);
    const [s] = await db.select().from(sessions).where(eq(sessions.id, "just-ended"));
    assert.deepEqual(await getLastSessionByMentor("a"), { mentor: s.endsAt.toISOString() });
  });

  it("skips cancelled and requested sessions", async () => {
    await add("c", "cancelled", -24);
    await add("r", "requested", -24);
    assert.deepEqual(await getLastSessionByMentor("a"), {});
  });
});
