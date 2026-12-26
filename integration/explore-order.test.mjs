/**
 * Explore's order against a real Postgres (#31, ADR-0029): what counts as
 * active, that private answers never do, and that incomplete mentors come last.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, profiles, availability, sessions, sessionOutcomes, sessionFeedback } = await import("../src/lib/db/schema.ts");
const { sql } = await import("drizzle-orm");
const { getMentors } = await import("../src/core/profiles/queries.ts");

after(closeDb);

const DAY = 86_400_000;
const OLD = new Date(Date.now() - 90 * DAY);
const profile = (id, over = {}) => ({
  id: `p-${id}`, userId: id, role: "mentor", slug: id, available: true,
  headline: "Designer", bio: "I help", expertise: ["ui"], createdAt: OLD, updatedAt: OLD, ...over,
});
const window = (id, createdAt = OLD) => ({ id: `w-${id}`, userId: id, dayOfWeek: 1, startTime: "09:00", endTime: "12:00", createdAt });
const order = async (filters) => (await getMentors(filters)).map((m) => m.user.id);

/** Two complete mentors with old profiles; whatever makes "x" active puts it first on any day. */
async function pair() {
  await db.insert(profiles).values([profile("x"), profile("y")]);
  await db.insert(availability).values([window("x"), window("y")]);
}
/** Which of the two is in the active group: checked against a third who always is. */
async function isActive(id) {
  await db.insert(profiles).values(profile("fresh", { updatedAt: new Date() }));
  await db.insert(availability).values(window("fresh"));
  await db.insert(profiles).values(profile("paused", { available: false }));
  await db.insert(availability).values(window("paused"));
  const ids = await order();
  assert.equal(ids.at(-1), "paused");
  const other = id === "x" ? "y" : "x";
  return ids.indexOf(id) < ids.indexOf(other) && ids.indexOf("fresh") < ids.indexOf(other) && ids.indexOf(other) === 2;
}

beforeEach(async () => {
  await resetDatabase(db, sql);
  await seedUsers(db, users, ["x", "y", "fresh", "paused", "bare", "mentee"]);
});

describe("Explore order (#31)", () => {
  it("lists active, quiet, paused, then incomplete, and returns no helper fields", async () => {
    await db.insert(profiles).values([
      profile("bare", { bio: "  ", updatedAt: new Date() }),
      profile("paused", { available: false, updatedAt: new Date() }),
      profile("y"),
      profile("fresh", { updatedAt: new Date() }),
      profile("x", { updatedAt: new Date() }), // complete but for availability
    ]);
    await db.insert(availability).values(["bare", "paused", "y", "fresh"].map((id) => window(id)));
    const rows = await getMentors();
    assert.deepEqual(rows.slice(0, 3).map((m) => m.user.id), ["fresh", "y", "paused"]);
    assert.deepEqual(rows.slice(3).map((m) => m.user.id).sort(), ["bare", "x"]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["profile", "user"]);
  });

  it("saving availability makes a mentor active", async () => {
    await pair();
    await db.insert(availability).values({ ...window("x", new Date()), id: "w-x2" });
    assert.equal(await isActive("x"), true);
  });

  it("a confirmed upcoming session makes a mentor active", async () => {
    await pair();
    await db.insert(sessions).values(sessionRow("s", "x", "mentee", "confirmed", -72));
    assert.equal(await isActive("x"), true);
  });

  it("a recent session the mentor says was held makes them active", async () => {
    await pair();
    await db.insert(sessions).values(sessionRow("s", "x", "mentee", "completed", 24 * 10));
    await db.insert(sessionOutcomes).values({ id: "o", sessionId: "s", userId: "x", held: true });
    assert.equal(await isActive("x"), true);
  });

  it("a request, a mentee's private answers or an old session don't", async () => {
    await pair();
    await db.insert(sessions).values([
      sessionRow("asked", "x", "mentee", "requested", -72),
      sessionRow("mentee-only", "x", "mentee", "completed", 24 * 10),
      sessionRow("old", "x", "mentee", "completed", 24 * 60),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "mentee-only", userId: "mentee", held: true },
      { id: "o2", sessionId: "old", userId: "x", held: true },
    ]);
    await db.insert(sessionFeedback).values({ id: "f", sessionId: "mentee-only", userId: "mentee", rating: 5 });
    assert.equal(await isActive("x"), false);
    assert.equal((await order())[0], "fresh");
  });

  it("filters still apply", async () => {
    await pair();
    await db.insert(profiles).values(profile("paused", { available: false, expertise: ["research"] }));
    assert.deepEqual((await order({ available: true })).sort(), ["x", "y"]);
    assert.deepEqual(await order({ expertise: "research" }), ["paused"]);
    assert.deepEqual(await order({ search: "RESEARCH" }), ["paused"]);
  });
});
