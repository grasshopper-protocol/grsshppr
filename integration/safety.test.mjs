/**
 * Report, block and hide against a real Postgres (#231, RFC-0018, ADR-0027):
 * a block cancels what's upcoming between two people and stops booking both
 * ways, a hidden profile is gone everywhere but for its owner, reports are
 * rate-limited and deleted 12 months after they're resolved.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, reports, blocks, profiles, availability } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");
const safety = await import("../src/core/safety/queries.ts");
const { getMentors, getProfileWithUser } = await import("../src/core/profiles/queries.ts");
const { bookSlot } = await import("../src/core/booking/queries.ts");

after(async () => {
  await closeDb();
});

const DAY = 86_400_000;

async function seed() {
  await resetDatabase(db, sql);
  await seedUsers(db, users, ["mentor", "mentee", "other"]);
  await db.insert(profiles).values([
    { id: "p-mentor", userId: "mentor", role: "mentor", slug: "mentor", available: true },
    { id: "p-mentee", userId: "mentee", role: "mentee", slug: "mentee" },
    { id: "p-other", userId: "other", role: "mentor", slug: "other", available: true },
  ]);
}

/** Availability every day 00:00–23:30 UTC with 30-minute sessions, so any half hour is offered. */
async function openAllDay(userId) {
  await db.insert(availability).values(
    [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      id: `${userId}-${day}`,
      userId,
      dayOfWeek: day,
      startTime: "00:00",
      endTime: "23:30",
      timezone: "UTC",
      sessionDuration: 30,
    }))
  );
}

function nextHalfHour(daysAhead) {
  const t = new Date(Date.now() + daysAhead * DAY);
  t.setUTCMinutes(t.getUTCMinutes() < 30 ? 30 : 60, 0, 0);
  return t;
}

describe("block (#231)", () => {
  beforeEach(seed);

  it("cancels open requests and upcoming sessions between the two, both ways, and keeps the past", async () => {
    await db.insert(sessions).values([
      sessionRow("upcoming", "mentor", "mentee", "confirmed", -48),
      sessionRow("requested", "mentor", "mentee", "requested", -72),
      sessionRow("past", "mentor", "mentee", "completed", 48),
      sessionRow("someone-else", "other", "mentee", "confirmed", -48),
    ]);

    // The mentor blocks the mentee: their sessions go, whoever is the mentor
    const result = await safety.blockUser("mentor", "mentee");
    assert.equal(result.ok, true);
    assert.deepEqual(result.cancelled.map((s) => s.id).sort(), ["requested", "upcoming"]);

    const status = Object.fromEntries((await db.select().from(sessions)).map((s) => [s.id, s.status]));
    assert.deepEqual(status, { upcoming: "cancelled", requested: "cancelled", past: "completed", "someone-else": "confirmed" });
    // No reason is recorded, so the block isn't revealed
    const [cancelled] = await db.select().from(sessions).where(eq(sessions.id, "upcoming"));
    assert.equal(cancelled.cancelReason, null);
  });

  it("is a no-op the second time", async () => {
    await safety.blockUser("mentee", "mentor");
    const again = await safety.blockUser("mentee", "mentor");
    assert.equal(again.ok, true);
    assert.equal((await db.select().from(blocks)).length, 1);
  });

  it("refuses yourself and people who don't exist", async () => {
    assert.deepEqual(await safety.blockUser("mentee", "mentee"), { ok: false, reason: "self" });
    assert.deepEqual(await safety.blockUser("mentee", "nobody"), { ok: false, reason: "not-found" });
  });

  it("stops booking both ways, and unblocking lets it through again", async () => {
    await openAllDay("mentor");
    const startsAt = nextHalfHour(2);
    const endsAt = new Date(startsAt.getTime() + 30 * 60_000);

    await safety.blockUser("mentor", "mentee"); // the mentor blocked; the mentee still can't book
    assert.deepEqual(await bookSlot({ mentorId: "mentor", menteeId: "mentee", startsAt, endsAt }), { ok: false, reason: "blocked" });
    assert.equal(await safety.isBlockedEitherWay("mentee", "mentor"), true);

    await safety.unblockUser("mentor", "mentee");
    assert.equal((await bookSlot({ mentorId: "mentor", menteeId: "mentee", startsAt, endsAt })).ok, true);
  });

  it("never leaves a live booking between two people after a block that raced it", async () => {
    await openAllDay("mentor");
    for (let i = 0; i < 10; i++) {
      await db.delete(blocks);
      const startsAt = nextHalfHour(2 + i);
      const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
      await Promise.all([
        bookSlot({ mentorId: "mentor", menteeId: "mentee", startsAt, endsAt }),
        safety.blockUser("mentee", "mentor"),
      ]);
      const live = (await db.select().from(sessions)).filter((s) => s.status === "requested" || s.status === "confirmed");
      assert.equal(live.length, 0, `round ${i}`);
    }
  });

  it("hides each from the other on Explore and their profile pages", async () => {
    await safety.blockUser("other", "mentee");
    const seenByMentee = (await getMentors({}, "mentee")).map((m) => m.profile.slug);
    assert.deepEqual(seenByMentee, ["mentor"]);
    assert.equal(await getProfileWithUser("other", "mentee"), null);
    // Everyone else still sees them
    assert.equal((await getProfileWithUser("other", "mentor"))?.profile.slug, "other");
    assert.equal((await getMentors({})).length, 2);
  });

  it("lists who you've blocked, and only yours", async () => {
    await safety.blockUser("mentee", "mentor");
    await safety.blockUser("other", "mentee");
    assert.deepEqual((await safety.listBlocked("mentee")).map((b) => b.userId), ["mentor"]);
  });
});

describe("hide (#231)", () => {
  beforeEach(seed);

  it("takes a mentor off Explore and their page, except for the owner", async () => {
    const result = await safety.hideUser("mentor");
    assert.equal(result.ok, true);

    assert.deepEqual((await getMentors({})).map((m) => m.profile.slug), ["other"]);
    assert.equal(await getProfileWithUser("mentor"), null);
    assert.equal(await getProfileWithUser("mentor", "mentee"), null);
    assert.equal((await getProfileWithUser("mentor", "mentor"))?.profile.slug, "mentor");
    assert.equal(await safety.isHidden("mentor"), true);

    await safety.unhideUser("mentor");
    assert.equal(await safety.isHidden("mentor"), false);
    assert.equal((await getMentors({})).length, 2);
  });

  it("keeps upcoming sessions unless asked to cancel them", async () => {
    await db.insert(sessions).values([
      sessionRow("a", "mentor", "mentee", "confirmed", -48),
      sessionRow("b", "other", "mentor", "requested", -48),
    ]);
    assert.equal((await safety.hideUser("mentor")).cancelled.length, 0);
    await safety.unhideUser("mentor");

    const result = await safety.hideUser("mentor", { cancelUpcoming: true });
    assert.deepEqual(result.cancelled.map((s) => s.id).sort(), ["a", "b"]);
  });

  it("marks the report actioned, and changes nothing when the report doesn't exist", async () => {
    const report = await safety.createReport({ reporterId: "mentee", reportedId: "mentor", reason: "spam" });
    const result = await safety.hideUser("mentor", { reportId: report.id, note: "spam links" });
    assert.equal(result.reportActioned, true);
    const [row] = await db.select().from(reports);
    assert.equal(row.status, "actioned");
    assert.equal(row.resolutionNote, "spam links");
    assert.ok(row.resolvedAt);

    await safety.unhideUser("mentor");
    assert.deepEqual(await safety.hideUser("mentor", { reportId: "missing" }), { ok: false, reason: "report-not-found" });
    assert.equal(await safety.isHidden("mentor"), false);
  });

  it("refuses an unknown slug", async () => {
    assert.deepEqual(await safety.hideUser("nobody"), { ok: false, reason: "not-found" });
  });
});

describe("reports (#231)", () => {
  beforeEach(seed);

  it("keeps the session only when the two share it", async () => {
    await db.insert(sessions).values([
      sessionRow("shared", "mentor", "mentee", "completed", 2),
      sessionRow("not-theirs", "other", "mentee", "completed", 2),
    ]);
    const ok = await safety.createReport({ reporterId: "mentee", reportedId: "mentor", sessionId: "shared", reason: "unsafe", details: "  hi  " });
    assert.equal(ok.sessionId, "shared");
    const forged = await safety.createReport({ reporterId: "mentee", reportedId: "mentor", sessionId: "not-theirs", reason: "unsafe" });
    assert.equal(forged.sessionId, null);
    const [row] = await db.select().from(reports).where(eq(reports.id, ok.id));
    assert.equal(row.details, "hi");
  });

  it("takes 5 reports a day per reporter, including at the same moment", async () => {
    const results = await Promise.all(
      Array.from({ length: 7 }, () => safety.createReport({ reporterId: "mentee", reportedId: "mentor", reason: "spam" }))
    );
    assert.equal(results.filter((r) => r.ok).length, 5);
    assert.equal(results.filter((r) => !r.ok && r.reason === "limit").length, 2);
    // Another reporter isn't affected
    assert.equal((await safety.createReport({ reporterId: "other", reportedId: "mentor", reason: "spam" })).ok, true);
  });

  it("counts only the last 24 hours", async () => {
    const yesterday = new Date(Date.now() - DAY - 60_000);
    for (let i = 0; i < 5; i++) await safety.createReport({ reporterId: "mentee", reportedId: "mentor", reason: "spam" }, yesterday);
    assert.equal((await safety.createReport({ reporterId: "mentee", reportedId: "mentor", reason: "spam" })).ok, true);
  });

  it("refuses yourself and people who don't exist", async () => {
    assert.deepEqual(await safety.createReport({ reporterId: "mentee", reportedId: "mentee", reason: "spam" }), { ok: false, reason: "self" });
    assert.deepEqual(await safety.createReport({ reporterId: "mentee", reportedId: "nobody", reason: "spam" }), { ok: false, reason: "not-found" });
  });

  it("deletes reports resolved over 12 months ago, and never open ones", async () => {
    const old = new Date(Date.now() - 400 * DAY);
    const recent = new Date(Date.now() - 30 * DAY);
    await db.insert(reports).values([
      { id: "old-resolved", reporterId: "mentee", reportedId: "mentor", reason: "spam", status: "dismissed", createdAt: old, resolvedAt: old },
      { id: "recent-resolved", reporterId: "mentee", reportedId: "mentor", reason: "spam", status: "actioned", createdAt: old, resolvedAt: recent },
      { id: "old-open", reporterId: "mentee", reportedId: "mentor", reason: "spam", createdAt: old },
    ]);
    assert.equal(await safety.deleteExpiredReports(), 1);
    assert.deepEqual((await db.select({ id: reports.id }).from(reports)).map((r) => r.id).sort(), ["old-open", "recent-resolved"]);
  });
});
