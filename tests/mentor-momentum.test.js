/**
 * Tests for src/lib/mentor-momentum.ts (#258)
 *
 * The goals list shows how long since the last session with a mentor: amber
 * after 14 days, a follow-up link after 21. `now` is passed in, never read.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mentorMomentum } from "../src/lib/mentor-momentum.ts";

const NOW = Date.parse("2027-01-30T12:00:00Z");
const daysBefore = (d, extraMs = 0) => new Date(NOW - d * 86_400_000 - extraMs).toISOString();

describe("mentorMomentum", () => {
  it("returns nothing when there is no last session", () => {
    assert.deepEqual(mentorMomentum(undefined, NOW), { daysAgo: null, isStale: false, needsRebook: false });
  });

  it("returns nothing before the clock is known", () => {
    assert.deepEqual(mentorMomentum(daysBefore(30), null), { daysAgo: null, isStale: false, needsRebook: false });
  });

  it("counts whole days, rounding down", () => {
    assert.equal(mentorMomentum(daysBefore(0, 3_600_000), NOW).daysAgo, 0);
    assert.equal(mentorMomentum(daysBefore(3, 3_600_000), NOW).daysAgo, 3);
  });

  it("turns amber only after 14 days", () => {
    assert.equal(mentorMomentum(daysBefore(14), NOW).isStale, false);
    assert.equal(mentorMomentum(daysBefore(15), NOW).isStale, true);
  });

  it("offers a follow-up only after 21 days", () => {
    assert.equal(mentorMomentum(daysBefore(21), NOW).needsRebook, false);
    const late = mentorMomentum(daysBefore(22), NOW);
    assert.equal(late.needsRebook, true);
    assert.equal(late.isStale, true);
  });
});
