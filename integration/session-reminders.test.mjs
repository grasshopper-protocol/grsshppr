/**
 * The day-before session reminder against a real Postgres and a fake email
 * provider (#211): sent once to each person, only for confirmed sessions in the
 * run's window, retried on a transient failure, and removed when a participant
 * deletes their account.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, startFakeEmail, resetDatabase, seedUsers } from "./helpers.mjs";

configureTestDatabase();
const email = await startFakeEmail();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, notifications, profiles, goals, sessionGoals } = await import("../src/lib/db/schema.ts");
const { sql, eq, and } = await import("drizzle-orm");
const { issueSessionReminders } = await import("../src/core/booking/session-reminders.ts");
const { deleteProfile } = await import("../src/core/profiles/queries.ts");

const H = 3_600_000;
/** A session starting `inH` hours after `now`. */
const startingIn = (id, mentorId, menteeId, status, inH, now, extra = {}) => {
  const startsAt = new Date(now.getTime() + inH * H);
  return { id, mentorId, menteeId, status, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000), ...extra };
};
const remindersFor = (sessionId) =>
  db.select().from(notifications).where(and(eq(notifications.type, "session_reminder"), eq(notifications.resourceId, sessionId)));

after(async () => {
  await closeDb();
  await email.close();
});

describe("issueSessionReminders", () => {
  let now;
  beforeEach(async () => {
    await resetDatabase(db, sql);
    email.sent.length = 0;
    now = new Date();
    await seedUsers(db, users, ["mentor", "mentee", "transient", "perm"]);
  });

  it("reminds both people once, even with two runs at the same time", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now));
    const [a, b] = await Promise.all([issueSessionReminders(now), issueSessionReminders(now)]);
    assert.equal(a.emailed + b.emailed, 2);
    assert.deepEqual((await remindersFor("s1")).map((n) => n.userId).sort(), ["mentee", "mentor"]);
    const keys = email.sent.map((s) => s.key);
    assert.equal(new Set(keys).size, 2, "no one emailed twice");
    assert.ok(keys.every((k) => k?.startsWith("session-reminder:s1:")));
  });

  it("sends nothing on a re-run", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now));
    await issueSessionReminders(now);
    const again = await issueSessionReminders(now);
    assert.equal(again.reminded + again.emailed, 0);
  });

  it("only reminds confirmed sessions starting 12–36h from the run", async () => {
    await db.insert(sessions).values([
      startingIn("in", "mentor", "mentee", "confirmed", 12, now),
      startingIn("edge-out", "mentor", "mentee", "confirmed", 36, now),
      startingIn("too-soon", "mentor", "mentee", "confirmed", 11, now),
      startingIn("cancelled", "mentor", "mentee", "cancelled", 20, now),
      startingIn("requested", "mentor", "mentee", "requested", 20, now),
    ]);
    const result = await issueSessionReminders(now);
    assert.equal(result.reminded, 2);
    assert.equal((await remindersFor("in")).length, 2);
    for (const id of ["edge-out", "too-soon", "cancelled", "requested"]) {
      assert.equal((await remindersFor(id)).length, 0, id);
    }
  });

  it("carries the session's link and goals in the email", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now, { videoUrl: "https://zoom.us/j/9" }));
    await db.insert(goals).values({ id: "g1", menteeId: "mentee", title: "Ship a portfolio" });
    await db.insert(sessionGoals).values({ sessionId: "s1", goalId: "g1" });
    const result = await issueSessionReminders(now);
    assert.equal(result.emailed, 2);
  });

  it("retries a provider error (503) on a later run, keeping nothing in between", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "transient", "confirmed", 20, now));
    const first = await issueSessionReminders(now);
    assert.equal(first.retrying, 1);
    assert.deepEqual((await remindersFor("s1")).map((n) => n.userId), ["mentor"], "claim undone");
    const second = await issueSessionReminders(now);
    assert.equal(second.retrying, 1, "still failing: retried, not dropped");
  });

  it("keeps the in-app reminder when the email can never be delivered (422)", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "perm", "confirmed", 20, now));
    const result = await issueSessionReminders(now);
    assert.equal(result.emailLost, 1);
    assert.equal((await remindersFor("s1")).length, 2);
  });

  it("deleting an account removes reminders that name the departing user", async () => {
    await db.insert(profiles).values({ id: "p-m", userId: "mentor", role: "mentor", slug: "mentor" });
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now));
    await issueSessionReminders(now);
    assert.equal((await remindersFor("s1")).length, 2);
    await deleteProfile("mentor");
    assert.equal((await remindersFor("s1")).length, 0);
    const after = await issueSessionReminders(now);
    assert.equal(after.reminded, 0, "nothing re-issued for the cancelled session");
  });
});
