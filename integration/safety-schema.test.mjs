/**
 * Safety tables against a real Postgres (#231, RFC-0018 §5, ADR-0027): a
 * report outlives either person's account and its session, a block goes with
 * either account, and a pair can only be blocked once.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, reports, blocks } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");

after(async () => {
  await closeDb();
});

describe("reports and blocks (#231)", () => {
  beforeEach(async () => {
    await resetDatabase(db, sql);
    await seedUsers(db, users, ["reporter", "reported", "other"]);
    await db.insert(sessions).values(sessionRow("s1", "reported", "reporter", "confirmed", 24));
  });

  it("keeps a report, unlinked, when the reporter, the reported person and the session go", async () => {
    await db.insert(reports).values({ id: "r1", reporterId: "reporter", reportedId: "reported", sessionId: "s1", reason: "harassment" });
    await db.delete(sessions).where(eq(sessions.id, "s1"));
    await db.delete(users).where(eq(users.id, "reporter"));
    await db.delete(users).where(eq(users.id, "reported"));

    const [row] = await db.select().from(reports).where(eq(reports.id, "r1"));
    assert.equal(row.reporterId, null);
    assert.equal(row.reportedId, null);
    assert.equal(row.sessionId, null);
    assert.equal(row.reason, "harassment");
    assert.equal(row.status, "open");
  });

  it("deletes a block when either person deletes their account", async () => {
    await db.insert(blocks).values([
      { blockerId: "reporter", blockedId: "reported" },
      { blockerId: "other", blockedId: "reporter" },
    ]);
    // Sessions block a raw user delete (deleteProfile reassigns them first)
    await db.delete(sessions).where(eq(sessions.id, "s1"));
    await db.delete(users).where(eq(users.id, "reporter"));
    assert.equal((await db.select().from(blocks)).length, 0);
  });

  it("allows one block per pair", async () => {
    await db.insert(blocks).values({ blockerId: "reporter", blockedId: "reported" });
    await assert.rejects(db.insert(blocks).values({ blockerId: "reporter", blockedId: "reported" }));
  });
});
