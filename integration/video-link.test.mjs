/**
 * A mentor's own video link against a real Postgres (#211, ADR-0026): copied
 * onto sessions on confirm, applied to the right upcoming sessions when it
 * changes, and never served by the queries behind public profiles.
 */

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { configureTestDatabase, resetDatabase, seedUsers, sessionRow } from "./helpers.mjs";

configureTestDatabase();
const { db, closeDb } = await import("../src/lib/db/index.ts");
const { users, sessions, profiles } = await import("../src/lib/db/schema.ts");
const { sql, eq } = await import("drizzle-orm");
const { updateSessionStatus, applyMentorVideoLink } = await import("../src/core/booking/queries.ts");
const { getProfileWithUser, getMentors, getProfileByUserId } = await import("../src/core/profiles/queries.ts");

const OWN = "https://zoom.us/j/111";
const MEET = "https://meet.google.com/abc-defg-hij";
const linkOf = async (id) => (await db.select({ v: sessions.videoUrl }).from(sessions).where(eq(sessions.id, id)))[0].v;

after(closeDb);

describe("mentor video link", () => {
  beforeEach(async () => {
    await resetDatabase(db, sql);
    await seedUsers(db, users, ["mentor", "mentee", "other"]);
    await db.insert(profiles).values([
      { id: "p-mentor", userId: "mentor", role: "mentor", slug: "mentor", available: true, videoUrl: OWN },
      { id: "p-other", userId: "other", role: "mentor", slug: "other", available: true },
    ]);
  });

  it("confirming copies the mentor's link onto a session with none", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "requested", -48));
    const row = await updateSessionStatus("s1", { from: "requested", to: "confirmed" });
    assert.equal(row.videoUrl, OWN);
  });

  it("confirming keeps a link the session already has", async () => {
    await db.insert(sessions).values({ ...sessionRow("s1", "mentor", "mentee", "requested", -48), videoUrl: MEET });
    await updateSessionStatus("s1", { from: "requested", to: "confirmed" });
    assert.equal(await linkOf("s1"), MEET);
  });

  it("confirming with a mentor who has no link leaves it empty, for Meet to fill", async () => {
    await db.insert(sessions).values(sessionRow("s1", "other", "mentee", "requested", -48));
    await updateSessionStatus("s1", { from: "requested", to: "confirmed" });
    assert.equal(await linkOf("s1"), null);
  });

  it("cancelling still drops the link", async () => {
    await db.insert(sessions).values(sessionRow("s1", "mentor", "mentee", "requested", -48));
    await updateSessionStatus("s1", { from: "requested", to: "confirmed" });
    await updateSessionStatus("s1", { from: "confirmed", to: "cancelled" });
    assert.equal(await linkOf("s1"), null);
  });

  it("a changed link reaches only upcoming confirmed sessions with no link or the old one", async () => {
    const NEW = "https://teams.microsoft.com/l/meetup-join/xyz";
    await db.insert(sessions).values([
      sessionRow("empty", "mentor", "mentee", "confirmed", -48),
      { ...sessionRow("old-own", "mentor", "mentee", "confirmed", -72), videoUrl: OWN },
      { ...sessionRow("meet", "mentor", "mentee", "confirmed", -96), videoUrl: MEET },
      sessionRow("past", "mentor", "mentee", "confirmed", 2),
      sessionRow("requested", "mentor", "mentee", "requested", -120),
      sessionRow("others", "other", "mentee", "confirmed", -48),
    ]);
    const changed = await applyMentorVideoLink(db, "mentor", { previous: OWN, next: NEW });
    assert.deepEqual(changed.map((s) => s.id).sort(), ["empty", "old-own"]);
    assert.equal(await linkOf("empty"), NEW);
    assert.equal(await linkOf("old-own"), NEW);
    assert.equal(await linkOf("meet"), MEET, "a Meet someone was sent stays");
    assert.equal(await linkOf("past"), null);
    assert.equal(await linkOf("requested"), null, "applied on confirm instead");
    assert.equal(await linkOf("others"), null);
  });

  it("a first link fills only sessions with none, and an unchanged link changes nothing", async () => {
    await db.insert(sessions).values([
      sessionRow("empty", "other", "mentee", "confirmed", -48),
      { ...sessionRow("meet", "other", "mentee", "confirmed", -72), videoUrl: MEET },
    ]);
    const first = await applyMentorVideoLink(db, "other", { previous: null, next: OWN });
    assert.deepEqual(first.map((s) => s.id), ["empty"]);
    assert.equal(await linkOf("meet"), MEET);
    assert.deepEqual(await applyMentorVideoLink(db, "other", { previous: OWN, next: OWN }), []);
  });

  it("the queries behind public profiles never return the link; the owner's own query does", async () => {
    const pub = await getProfileWithUser("mentor");
    assert.equal(pub.profile.slug, "mentor");
    assert.ok(!("videoUrl" in pub.profile), "not on the public mentor page");
    const listed = await getMentors();
    assert.equal(listed.length, 2);
    assert.ok(listed.every((r) => !("videoUrl" in r.profile)), "not on Explore");
    assert.equal((await getProfileByUserId("mentor")).videoUrl, OWN, "the mentor sees their own");
  });
});
