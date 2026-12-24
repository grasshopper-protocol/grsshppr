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
const { getHeldSessionCount } = await import("../src/core/booking/queries.ts");
const { issueFeedbackPrompts } = await import("../src/core/booking/feedback-prompts.ts");
const { getBaseline } = await import("../src/core/metrics/baseline.ts");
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
    assert.deepEqual(result, { expired: 1, emailed: 0, emailFailed: 1 });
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

describe("getHeldSessionCount", () => {
  it("counts sessions someone confirmed or rated, never a No, never an unanswered one", async () => {
    await db.insert(sessions).values([
      sessionRow("yes", "mentor", "mentee", "completed", 30),
      sessionRow("rated", "mentor", "mentee", "completed", 30),
      sessionRow("disputed", "mentor", "mentee", "completed", 30),
      sessionRow("silent", "mentor", "mentee", "completed", 30),
      sessionRow("cancelled", "mentor", "mentee", "cancelled", 30),
      sessionRow("other-mentor", "other", "mentee", "completed", 30),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "yes", userId: "mentee", held: true },
      { id: "o2", sessionId: "disputed", userId: "mentor", held: true },
      { id: "o3", sessionId: "disputed", userId: "mentee", held: false },
      { id: "o4", sessionId: "other-mentor", userId: "mentee", held: true },
    ]);
    await db.insert(sessionFeedback).values({ id: "f1", sessionId: "rated", userId: "mentee", rating: 4 });
    assert.equal(await getHeldSessionCount("mentor"), 2);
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
  });
});
