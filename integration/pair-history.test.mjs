/**
 * "Your sessions with {name}" against a real Postgres (#225): only this pair's
 * sessions, either way round, never the current one, never anyone else's, and
 * nothing when the partner is the shared "Deleted user" placeholder.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, notes, goals, sessionGoals, sessionOutcomes, sessionFeedback } = await import("../src/lib/db/schema.ts");
const { sql } = await import("drizzle-orm");
const { getSessionsBetween, getHeldCountsByMentor } = await import("../src/core/booking/queries.ts");
const { DELETED_USER } = await import("../src/lib/account-deletion.ts");

after(async () => {
  await closeDb();
});

describe("getSessionsBetween (#225)", () => {
  beforeEach(async () => {
    await resetDatabase(db, sql);
    await seedUsers(db, users, ["ana", "ben", "cat", { id: DELETED_USER.id, name: DELETED_USER.name, email: "deleted@example.test" }]);
    await db.insert(sessions).values([
      sessionRow("current", "ana", "ben", "confirmed", -24),
      sessionRow("older", "ana", "ben", "completed", 240),
      sessionRow("newer", "ana", "ben", "completed", 48),
      sessionRow("swapped", "ben", "ana", "cancelled", 120), // ben mentoring ana
      sessionRow("third-person", "ana", "cat", "completed", 24),
      sessionRow("gone-1", "ana", DELETED_USER.id, "completed", 72),
    ]);
  });

  it("lists only this pair's other sessions, either way round, newest first", async () => {
    const { items, total } = await getSessionsBetween("ben", "ana", { exceptId: "current" });
    assert.equal(total, 3);
    assert.deepEqual(items.map((s) => s.id), ["newer", "swapped", "older"]);
  });

  it("shows the same history to both people", async () => {
    const a = await getSessionsBetween("ana", "ben", { exceptId: "current" });
    const b = await getSessionsBetween("ben", "ana", { exceptId: "current" });
    assert.deepEqual(a.items.map((s) => s.id), b.items.map((s) => s.id));
  });

  it("labels from the viewer's own answer only", async () => {
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "newer", userId: "ana", held: true },
      { id: "o2", sessionId: "older", userId: "ben", held: false },
    ]);
    const forAna = Object.fromEntries((await getSessionsBetween("ana", "ben")).items.map((s) => [s.id, s.label]));
    assert.equal(forAna.newer, "held");
    assert.equal(forAna.older, "completed"); // ben's "No" stays private
    const forBen = Object.fromEntries((await getSessionsBetween("ben", "ana")).items.map((s) => [s.id, s.label]));
    assert.equal(forBen.older, "didn't happen");
    assert.equal(forBen.newer, "completed");
  });

  it("includes linked goals and the latest note, once per session", async () => {
    await db.insert(goals).values({ id: "g1", menteeId: "ben", title: "Ship a portfolio" });
    await db.insert(sessionGoals).values({ sessionId: "newer", goalId: "g1" });
    await db.insert(notes).values([
      { id: "n-old", sessionId: "newer", content: "first draft", updatedAt: new Date(Date.now() - 60_000) },
      { id: "n-new", sessionId: "newer", content: "Agreed next steps", updatedAt: new Date() },
    ]);
    const { items } = await getSessionsBetween("ana", "ben", { exceptId: "current" });
    const newer = items.filter((s) => s.id === "newer");
    assert.equal(newer.length, 1);
    assert.deepEqual(newer[0].goals, ["Ship a portfolio"]);
    assert.equal(newer[0].notePreview, "Agreed next steps");
    assert.equal(items.find((s) => s.id === "older").notePreview, null);
  });

  it("limits the list but reports the full count", async () => {
    const { items, total } = await getSessionsBetween("ana", "ben", { limit: 2 });
    assert.equal(items.length, 2);
    assert.equal(total, 4);
  });

  it("is empty for the Deleted user placeholder, which stands for many people", async () => {
    assert.deepEqual(await getSessionsBetween("ana", DELETED_USER.id), { items: [], total: 0, held: 0 });
  });
});

describe("the pair's rings (#289)", () => {
  beforeEach(async () => {
    await resetDatabase(db, sql);
    await seedUsers(db, users, ["ana", "ben", "cat"]);
    await db.insert(sessions).values([
      sessionRow("current", "ana", "ben", "completed", 24),
      sessionRow("yes", "ana", "ben", "completed", 48),
      sessionRow("rated", "ana", "ben", "completed", 96),
      sessionRow("ben-said-no", "ana", "ben", "completed", 120),
      sessionRow("cancelled", "ana", "ben", "cancelled", 150),
      sessionRow("other-mentor", "cat", "ben", "completed", 200),
    ]);
    await db.insert(sessionOutcomes).values([
      { id: "o1", sessionId: "current", userId: "ben", held: true },
      { id: "o2", sessionId: "yes", userId: "ben", held: true },
      { id: "o3", sessionId: "ben-said-no", userId: "ben", held: false },
      { id: "o4", sessionId: "ben-said-no", userId: "ana", held: true },
      { id: "o5", sessionId: "cancelled", userId: "ben", held: true },
      { id: "o6", sessionId: "other-mentor", userId: "ben", held: true },
    ]);
    await db.insert(sessionFeedback).values({ id: "f1", sessionId: "rated", userId: "ben", rating: 5 });
  });

  it("counts the viewer's own held sessions with this partner, leaving out the current one", async () => {
    // yes + rated; ben's No outweighs ana's Yes for ben; cancelled never counts
    assert.equal((await getSessionsBetween("ben", "ana", { exceptId: "current" })).held, 2);
    assert.equal((await getSessionsBetween("ben", "ana")).held, 3);
  });

  it("never reads the partner's private answer", async () => {
    // ana only answered ben-said-no, with a Yes: one ring for her, whatever ben said
    assert.equal((await getSessionsBetween("ana", "ben")).held, 1);
  });

  it("gives a mentee one count per mentor, from their own answers", async () => {
    assert.deepEqual(await getHeldCountsByMentor("ben"), { ana: 3, cat: 1 });
    assert.deepEqual(await getHeldCountsByMentor("ana"), {});
  });
});
