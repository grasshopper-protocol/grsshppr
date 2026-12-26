import { test } from "node:test";
import assert from "node:assert/strict";
import { missingProfileParts, mentorGroup, orderMentors } from "../src/lib/mentor-order.ts";

const mentor = (over = {}) => ({
  id: "m", headline: "Designer", bio: "I help", expertise: ["ui"], hasAvailability: true, available: true, active: true, ...over,
});

test("a complete profile is missing nothing", () => {
  assert.deepEqual(missingProfileParts(mentor()), []);
});

test("blank text and empty lists count as missing", () => {
  assert.deepEqual(
    missingProfileParts({ headline: "  ", bio: null, expertise: [], hasAvailability: false }),
    ["headline", "bio", "expertise", "availability"],
  );
  assert.deepEqual(missingProfileParts(mentor({ expertise: [" "] })), ["expertise"]);
  assert.deepEqual(missingProfileParts(mentor({ expertise: null })), ["expertise"]);
});

test("groups: active, quiet, paused, incomplete", () => {
  assert.equal(mentorGroup(mentor()), 0);
  assert.equal(mentorGroup(mentor({ active: false })), 1);
  assert.equal(mentorGroup(mentor({ available: false })), 2);
  assert.equal(mentorGroup(mentor({ bio: null })), 3);
  assert.equal(mentorGroup(mentor({ bio: null, available: false })), 3);
});

test("groups come in order whatever the day", () => {
  const rows = [mentor({ id: "bare", bio: "" }), mentor({ id: "paused", available: false }), mentor({ id: "quiet", active: false }), mentor({ id: "active" })];
  for (const day of ["2026-01-01", "2026-01-02", "2026-06-15"]) {
    assert.deepEqual(orderMentors(rows, (r) => r, new Date(`${day}T12:00:00Z`)).map((r) => r.id), ["active", "quiet", "paused", "bare"]);
  }
});

test("inside a group the order holds all day, whatever the input order, and changes between days", () => {
  const rows = Array.from({ length: 12 }, (_, i) => mentor({ id: `m${i}` }));
  const at = (t, input = rows) => orderMentors(input, (r) => r, new Date(t)).map((r) => r.id).join();
  assert.equal(at("2026-01-01T00:00:00Z"), at("2026-01-01T23:59:59Z", [...rows].reverse()));
  assert.notEqual(at("2026-01-01T12:00:00Z"), at("2026-01-02T12:00:00Z"));
});

test("over time everyone gets their turn at the top", () => {
  const rows = ["a", "b", "c", "d"].map((id) => mentor({ id }));
  const firsts = { a: 0, b: 0, c: 0, d: 0 };
  for (let i = 0; i < 400; i++) firsts[orderMentors(rows, (r) => r, new Date(Date.UTC(2026, 0, 1 + i)))[0].id]++;
  for (const n of Object.values(firsts)) assert.ok(n > 60 && n < 140, JSON.stringify(firsts));
});
