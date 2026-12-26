/**
 * Session outcomes against a real Postgres (#230, ADR-0025): request expiry
 * racing itself, the one-answer-per-person constraint, the held count, and
 * the baseline's aggregates.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, startFakeEmail, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const email = await startFakeEmail();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, notifications, sessionFeedback, sessionOutcomes } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");
const { expireRequests } = await import("../src/core/booking/request-expiry.ts");
const { getPublicHeldSessionCount, getPublicHeldSessionCounts, updateSessionStatus } = await import("../src/core/booking/queries.ts");
const { issueFeedbackPrompts } = await import("../src/core/booking/feedback-prompts.ts");
const { getBaseline } = await import("../src/core/metrics/baseline.ts");
const { getMentorStats, getMenteeStats } = await import("../src/core/dashboard/queries.ts");
const { DELETED_USER } = await import("../src/lib/account-deletion.ts");

const DAY = 86_400_000;
const statusOf = async (id) => (await db.select().from(sessions).where(eq(sessions.id, id)))[0].status;
/** A pending request made `madeDaysAgo` days ago for a slot `startsInDays` days away. */
const request = (id, mentorId, menteeId, madeDaysAgo, startsInDays) => {
  const startsAt = new Date(Date.now() + startsInDays * DAY);
  return {
    id, mentorId, menteeId, status: "requested",
    createdAt: new Date(Date.now() - madeDaysAgo * DAY),
    startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000),
  };
};

after(async () => {
  await closeDb();
  await email.close();
});

beforeEach(async () => {
  await resetDatabase(db, sql);
  email.sent.length = 0;
  await seedUsers(db, users, ["mentor", "mentee", "other", "perm"]);
});

describe("expireRequests", () => {
  it("expires requests past their start time or 7 days old, and leaves the rest", async () => {
    await db.insert(sessions).values([
      request("past-slot", "mentor", "mentee", 1, -0.1),
      request("week-old", "mentor", "mentee", 7, 20),
      request("fresh", "mentor", "mentee", 1, 3),
      { ...request("confirmed", "mentor", "mentee", 9, -0.1), status: "confirmed" },
    ]);
    const result = await expireRequests();
    assert.equal(result.expired, 2);
    assert.equal(await statusOf("past-slot"), "expired");
    assert.equal(await statusOf("week-old"), "expired");
    assert.equal(await statusOf("fresh"), "requested");
    assert.equal(await statusOf("confirmed"), "confirmed");
  });

  it("notifies both people once and emails the mentee once, even with two runs at once", async () => {
    await db.insert(sessions).values(request("s1", "mentor", "mentee", 8, 10));
    await db.insert(notifications).values({
      id: "n-confirm", userId: "mentor", type: "action_required:confirm", message: "Confirm", resourceId: "s1", priority: "action",
    });
    const [a, b] = await Promise.all([expireRequests(), expireRequests()]);
    assert.equal(a.expired + b.expired, 1);
    const notes = await db.select().from(notifications).where(eq(notifications.type, "request_expired"));
    assert.deepEqual(notes.map((n) => n.userId).sort(), ["mentee", "mentor"]);
    assert.deepEqual(email.sent.map((s) => [s.to, s.key]), [["mentee@example.test", "request-expired:s1"]]);
    const [confirm] = await db.select().from(notifications).where(eq(notifications.id, "n-confirm"));
    assert.equal(confirm.read, true, "the mentor's confirm prompt is resolved");
  });

  it("counts an email that couldn't be delivered, keeping the expiry and in-app note", async () => {
    await db.insert(sessions).values(request("s1", "mentor", "perm", 8, 10));
    const result = await expireRequests();
    assert.deepEqual(result, { expired: 1, silent: 0, emailed: 0, emailFailed: 1 });
    assert.equal(await statusOf("s1"), "expired");
  });

  it("expires a deleted account's request without notifying anyone", async () => {
    await seedUsers(db, users, [{ id: DELETED_USER.id, name: DELETED_USER.name, email: "deleted@example.test" }]);
    await db.insert(sessions).values(request("s1", DELETED_USER.id, "mentee", 8, 10));
    const result = await expireRequests();
    assert.equal(result.expired, 1);
    assert.equal((await db.select().from(notifications)).length, 0);
    assert.equal(email.sent.length, 0);
  });
});

describe("expireRequests: old requests (#230)", () => {
  it("expires a 60-day-old request with no email and no notifications", async () => {
    await db.insert(sessions).values(request("ancient", "mentor", "mentee", 60, -55));
    await db.insert(notifications).values({
      id: "n-confirm", userId: "mentor", type: "action_required:confirm", message: "Confirm", resourceId: "ancient", priority: "action",
    });
    const result = await expireRequests();
    assert.deepEqual(result, { expired: 1, silent: 1, emailed: 0, emailFailed: 0 });
    assert.equal(await statusOf("ancient"), "expired");
    assert.equal((await db.select().from(notifications).where(eq(notifications.type, "request_expired"))).length, 0);
    assert.equal(email.sent.length, 0);
    const [confirm] = await db.select().from(notifications).where(eq(notifications.id, "n-confirm"));
    assert.equal(confirm.read, true, "the stale confirm prompt is still cleared");
  });

  it("tells people about a request that fell due within 48 hours, in the same run", async () => {
    await db.insert(sessions).values([
      request("ancient", "mentor", "mentee", 60, -55),
      request("recent", "mentor", "other", 8, 10), // due a day ago
    ]);
    const result = await expireRequests();
    assert.deepEqual(result, { expired: 2, silent: 1, emailed: 1, emailFailed: 0 });
    assert.deepEqual(email.sent.map((s) => s.key), ["request-expired:recent"]);
    const notes = await db.select().from(notifications).where(eq(notifications.type, "request_expired"));
    assert.deepEqual([...new Set(notes.map((n) => n.resourceId))], ["recent"]);
  });
});

describe("a confirm racing the expiry job (#230)", () => {
  const confirm = (id, executor) => updateSessionStatus(id, { from: "requested", to: "confirmed" }, undefined, executor);
  const expiryNotes = () => db.select().from(notifications).where(eq(notifications.type, "request_expired"));

  it("lets exactly one win when both run at once", async () => {
    for (let i = 0; i < 5; i++) {
      await resetDatabase(db, sql);
      email.sent.length = 0;
      await seedUsers(db, users, ["mentor", "mentee"]);
      await db.insert(sessions).values(request("s1", "mentor", "mentee", 8, 10));
      const [expiry, confirmed] = await Promise.all([expireRequests(), confirm("s1")]);
      const status = await statusOf("s1");
      assert.equal(expiry.expired + (confirmed ? 1 : 0), 1, "exactly one write landed");
      assert.equal(status, confirmed ? "confirmed" : "expired");
      if (confirmed) {
        assert.equal((await expiryNotes()).length, 0);
        assert.equal(email.sent.length, 0);
      }
    }
  });

  it("sends no expiry note or email when the confirm lands first", async () => {
    await db.insert(sessions).values(request("s1", "mentor", "mentee", 8, 10));
    let expiry;
    await db.transaction(async (tx) => {
      assert.ok(await confirm("s1", tx));
      // The expiry job reaches the row while the confirm still holds it
      expiry = expireRequests();
      await new Promise((r) => setTimeout(r, 200));
    });
    assert.equal((await expiry).expired, 0);
    assert.equal(await statusOf("s1"), "confirmed");
    assert.equal((await expiryNotes()).length, 0);
    assert.equal(email.sent.length, 0);
  });

  it("refuses a confirm once the request has expired, instead of overwriting it", async () => {
    await db.insert(sessions).values(request("s1", "mentor", "mentee", 8, 10));
    assert.equal((await expireRequests()).expired, 1);
    assert.equal(await confirm("s1"), undefined);
    assert.equal(await statusOf("s1"), "expired");
  });
});

describe("session_outcomes", () => {
  it("stores one answer per person per session", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "completed", 30));
    await db.insert(sessionOutcomes).values({ id: "o1", sessionId: "s1", userId: "mentee", held: true });
    const repeat = await db
      .insert(sessionOutcomes)
      .values({ id: "o2", sessionId: "s1", userId: "mentee", held: false })
      .onConflictDoNothing()
      .returning();
    assert.equal(repeat.length, 0);
  });

  it("goes with the person who answered when their account is deleted (ADR-0016)", async () => {
    await seedUsers(db, users, [{ id: DELETED_USER.id, name: DELETED_USER.name, email: "deleted@example.test" }]);
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "completed", 30));
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "s1", userId: "mentee", held: true },
      { id: "o2", sessionId: "s1", userId: "mentor", held: true },
    ]);
    // Account deletion keeps the session under the placeholder, then deletes the user
    await db.update(sessions).set({ menteeId: DELETED_USER.id }).where(eq(sessions.id, "s1"));
    await db.delete(users).where(eq(users.id, "mentee"));
    assert.deepEqual((await db.select().from(sessionOutcomes)).map((o) => o.userId), ["mentor"]);
  });

  it("goes with the session", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "completed", 30));
    await db.insert(sessionOutcomes).values({ id: "o1", sessionId: "s1", userId: "mentee", held: true });
    await db.delete(sessions).where(eq(sessions.id, "s1"));
    assert.equal((await db.select().from(sessionOutcomes)).length, 0);
  });
});

describe("dashboard held counts (#230)", () => {
  it("each person's count uses only their own answers", async () => {
    await db.insert(sessions).values([
      sessionRow("both-yes", "mentor", "mentee", "completed", 30),
      sessionRow("mentor-yes-mentee-no", "mentor", "mentee", "completed", 30),
      sessionRow("mentee-yes-mentor-no", "mentor", "mentee", "completed", 30),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "both-yes", userId: "mentor", held: true },
      { id: "o2", sessionId: "both-yes", userId: "mentee", held: true },
      { id: "o3", sessionId: "mentor-yes-mentee-no", userId: "mentor", held: true },
      { id: "o4", sessionId: "mentor-yes-mentee-no", userId: "mentee", held: false },
      { id: "o5", sessionId: "mentee-yes-mentor-no", userId: "mentor", held: false },
      { id: "o6", sessionId: "mentee-yes-mentor-no", userId: "mentee", held: true },
    ]);
    // The mentor sees their two Yeses; the mentee's No doesn't show.
    assert.equal((await getMentorStats("mentor")).completedSessions, 2);
    // The mentee sees their two Yeses; the mentor's No doesn't show.
    assert.equal((await getMenteeStats("mentee")).sessionsAttended, 2);
  });
});

describe("getPublicHeldSessionCount (#230)", () => {
  it("counts sessions the mentor confirmed or rated, never the mentee's answers", async () => {
    await db.insert(sessions).values([
      sessionRow("mentor-yes", "mentor", "mentee", "completed", 30),
      sessionRow("mentor-rated", "mentor", "mentee", "completed", 30),
      sessionRow("mentor-yes-mentee-no", "mentor", "mentee", "completed", 30),
      sessionRow("mentor-no", "mentor", "mentee", "completed", 30),
      sessionRow("mentee-yes", "mentor", "mentee", "completed", 30),
      sessionRow("mentee-rated", "mentor", "mentee", "completed", 30),
      sessionRow("silent", "mentor", "mentee", "completed", 30),
      sessionRow("cancelled", "mentor", "mentee", "cancelled", 30),
      sessionRow("other-mentor", "other", "mentee", "completed", 30),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "mentor-yes", userId: "mentor", held: true },
      { id: "o2", sessionId: "mentor-yes-mentee-no", userId: "mentor", held: true },
      { id: "o3", sessionId: "mentor-yes-mentee-no", userId: "mentee", held: false },
      { id: "o4", sessionId: "mentor-no", userId: "mentor", held: false },
      { id: "o5", sessionId: "mentee-yes", userId: "mentee", held: true },
      { id: "o6", sessionId: "other-mentor", userId: "other", held: true },
      { id: "o7", sessionId: "cancelled", userId: "mentor", held: true },
    ]);
    await db.insert(sessionFeedback).values([
      { id: "f1", sessionId: "mentor-rated", userId: "mentor", rating: 4 },
      { id: "f2", sessionId: "mentor-no", userId: "mentor", rating: 4 },
      { id: "f3", sessionId: "mentee-rated", userId: "mentee", rating: 5 },
    ]);
    // mentor-yes, mentor-rated, and mentor-yes-mentee-no (the mentee's No is private)
    assert.equal(await getPublicHeldSessionCount("mentor"), 3);
  });

  it("doesn't move when the mentee privately says No", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "completed", 30));
    await db.insert(sessionOutcomes).values({ id: "o1", sessionId: "s1", userId: "mentor", held: true });
    assert.equal(await getPublicHeldSessionCount("mentor"), 1);
    await db.insert(sessionOutcomes).values({ id: "o2", sessionId: "s1", userId: "mentee", held: false });
    assert.equal(await getPublicHeldSessionCount("mentor"), 1);
  });
});

describe("getPublicHeldSessionCounts (#289)", () => {
  it("gives each mentor the same number as their profile, in one query", async () => {
    await db.insert(sessions).values([
      sessionRow("a1", "mentor", "mentee", "completed", 30),
      sessionRow("a2", "mentor", "mentee", "completed", 30),
      sessionRow("a-no", "mentor", "mentee", "completed", 30),
      sessionRow("b1", "other", "mentee", "completed", 30),
      sessionRow("b-mentee-only", "other", "mentee", "completed", 30),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "a1", userId: "mentor", held: true },
      { id: "o2", sessionId: "a2", userId: "mentor", held: true },
      { id: "o3", sessionId: "a-no", userId: "mentor", held: false },
      { id: "o4", sessionId: "b1", userId: "other", held: true },
      { id: "o5", sessionId: "b-mentee-only", userId: "mentee", held: true },
    ]);
    const counts = await getPublicHeldSessionCounts(["mentor", "other", "mentee"]);
    assert.equal(counts.get("mentor"), await getPublicHeldSessionCount("mentor"));
    assert.equal(counts.get("mentor"), 2);
    assert.equal(counts.get("other"), 1, "the mentee's own Yes never counts publicly");
    assert.equal(counts.has("mentee"), false, "no held sessions: left out, read as 0");
  });

  it("asks nothing of the database for an empty list", async () => {
    assert.equal((await getPublicHeldSessionCounts([])).size, 0);
  });
});

describe("feedback prompts after an answer", () => {
  it("doesn't prompt someone who already answered", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "completed", 30));
    await db.insert(sessionOutcomes).values({ id: "o1", sessionId: "s1", userId: "mentee", held: false });
    const result = await issueFeedbackPrompts();
    assert.equal(result.prompted, 1, "only the mentor");
  });
});

describe("getBaseline", () => {
  it("aggregates the live tables", async () => {
    await db.insert(sessions).values([
      sessionRow("a", "mentor", "mentee", "completed", 30),
      sessionRow("b", "mentor", "mentee", "completed", 30),
      sessionRow("c", "mentor", "other", "completed", 30),
      sessionRow("x", "mentor", "other", "expired", 30),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "a", userId: "mentee", held: true },
      { id: "o2", sessionId: "c", userId: "other", held: false },
    ]);
    await db.insert(sessionFeedback).values({ id: "f1", sessionId: "b", userId: "mentor", rating: 5 });
    const b = await getBaseline();
    assert.equal(b.requests, 4);
    assert.equal(b.expired, 1);
    assert.equal(b.held, 2);
    assert.equal(b.notHeld, 1);
    assert.equal(b.pairsWith2PlusHeld, 1);
    assert.equal(b.avgHeldPerActiveMentor, 2);
    assert.equal(b.outcomeResponseRate, 100);
    assert.equal(b.smallNumbers, true, "one mentor");
  });

  it("counts only sessions starting on or after --since", async () => {
    await db.insert(sessions).values([
      sessionRow("old", "mentor", "mentee", "completed", 24 * 40),
      sessionRow("new", "mentor", "mentee", "completed", 24 * 2),
      sessionRow("new-x", "mentor", "other", "expired", 24 * 2),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "old", userId: "mentee", held: true },
      { id: "o2", sessionId: "new", userId: "mentee", held: false },
    ]);
    const b = await getBaseline({ since: new Date(Date.now() - 10 * DAY) });
    assert.equal(b.requests, 2);
    assert.equal(b.held, 0);
    assert.equal(b.notHeld, 1);
    assert.equal(b.expired, 1);
  });
});
