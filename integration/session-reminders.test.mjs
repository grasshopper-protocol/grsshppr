/**
 * The day-before session reminder against a real Postgres and a fake email
 * provider (#211): sent once to each person, only for confirmed sessions in the
 * run's window, with no gap between daily runs that fire late in their hour,
 * retried once in-run on a transient failure (and otherwise counted as lost),
 * and removed when a participant deletes their account.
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

  it("only reminds confirmed sessions starting 12–38h from the run", async () => {
    await db.insert(sessions).values([
      startingIn("in", "mentor", "mentee", "confirmed", 12, now),
      startingIn("in-overlap", "mentor", "mentee", "confirmed", 37.5, now),
      startingIn("edge-out", "mentor", "mentee", "confirmed", 38, now),
      startingIn("too-soon", "mentor", "mentee", "confirmed", 11, now),
      startingIn("cancelled", "mentor", "mentee", "cancelled", 20, now),
      startingIn("requested", "mentor", "mentee", "requested", 20, now),
    ]);
    const result = await issueSessionReminders(now);
    assert.equal(result.reminded, 4);
    assert.equal((await remindersFor("in")).length, 2);
    assert.equal((await remindersFor("in-overlap")).length, 2);
    for (const id of ["edge-out", "too-soon", "cancelled", "requested"]) {
      assert.equal((await remindersFor(id)).length, 0, id);
    }
  });

  it("carries the session's link and goals in the email, with the time in the subject", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now, { videoUrl: "https://zoom.us/j/9" }));
    await db.insert(goals).values({ id: "g1", menteeId: "mentee", title: "Ship a portfolio" });
    await db.insert(sessionGoals).values({ sessionId: "s1", goalId: "g1" });
    const result = await issueSessionReminders(now);
    assert.equal(result.emailed, 2);
    const toMentee = email.sent.find((m) => m.to === "mentee@example.test");
    assert.match(toMentee.subject, /^Coming up .+ UTC: your session with mentor$/);
    assert.match(toMentee.html, /https:\/\/zoom\.us\/j\/9/);
    assert.match(toMentee.html, /Ship a portfolio/);
    const [note] = (await remindersFor("s1")).filter((n) => n.userId === "mentee");
    assert.equal(note.message, "Coming up: your session with mentor");
  });

  it("without a link, asks the mentor to add one and tells the mentee who will share it", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "mentee", "confirmed", 20, now));
    await issueSessionReminders(now);
    const html = (to) => email.sent.find((m) => m.to === to).html.replace(/<!-- -->/g, "");
    assert.match(html("mentor@example.test"), /You haven(&#x27;|')t added a video link\./);
    assert.match(html("mentor@example.test"), /href="[^"]*\/profile"/);
    assert.match(html("mentor@example.test"), /send\s+mentee a link before you meet/);
    assert.match(html("mentee@example.test"), /The meeting link isn(&#x27;|')t set yet\. mentor will share it before you meet\./);
    assert.doesNotMatch(html("mentee@example.test"), /\/profile"/);
  });

  it("retries a provider error (503) once in the run, then counts it lost; the next day's run has moved on", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "transient", "confirmed", 20, now));
    const first = await issueSessionReminders(now);
    assert.equal(first.lost, 1);
    assert.equal(first.emailed, 1, "the mentor's reminder went out");
    assert.equal(email.sent.filter((m) => m.to === "transient@example.test").length, 2, "tried twice in the run");
    assert.deepEqual((await remindersFor("s1")).map((n) => n.userId), ["mentor"], "claim undone");

    // The session now starts 4h before the next daily run: outside its window.
    email.sent.length = 0;
    const second = await issueSessionReminders(new Date(now.getTime() + 24 * H));
    assert.equal(second.reminded + second.emailed + second.lost, 0);
    assert.equal(email.sent.length, 0);
  });

  it("a lost reminder for a session in the 2h overlap is picked up by the next day's run", async () => {
    await db.insert(sessions).values(startingIn("s1", "mentor", "transient", "confirmed", 37, now));
    const first = await issueSessionReminders(now);
    assert.equal(first.lost, 1);
    await db.update(users).set({ email: "recovered@example.test" }).where(eq(users.id, "transient"));

    email.sent.length = 0;
    const second = await issueSessionReminders(new Date(now.getTime() + 24 * H));
    assert.equal(second.emailed, 1);
    assert.deepEqual(email.sent.map((m) => m.to), ["recovered@example.test"], "the mentor is not reminded twice");
    assert.deepEqual((await remindersFor("s1")).map((n) => n.userId).sort(), ["mentor", "transient"]);
  });

  it("leaves no gap when the next day's cron fires late in its hour, and reminds no one twice", async () => {
    const run1 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 9, 0));
    const run2 = new Date(run1.getTime() + 24 * H + 59 * 60_000); // 09:59 the next day
    // From the first run's earliest to the second run's latest, including the
    // hour a 36h window would have missed (21:00–21:59 on day two).
    const offsets = [12, 24, 36, 36.5, 37.5, 38, 49, 62.9];
    await db.insert(sessions).values(
      offsets.map((h, i) => {
        const startsAt = new Date(run1.getTime() + h * H);
        return { id: `j${i}`, mentorId: "mentor", menteeId: "mentee", status: "confirmed", startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000) };
      })
    );
    const a = await issueSessionReminders(run1);
    const b = await issueSessionReminders(run2);
    assert.equal(a.deferred + b.deferred + a.lost + b.lost, 0);
    assert.equal(a.emailed + b.emailed, offsets.length * 2);
    for (let i = 0; i < offsets.length; i++) {
      assert.deepEqual((await remindersFor(`j${i}`)).map((n) => n.userId).sort(), ["mentee", "mentor"], `j${i} (+${offsets[i]}h)`);
    }
    assert.equal(new Set(email.sent.map((m) => m.key)).size, email.sent.length, "no email sent twice");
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
