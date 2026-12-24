/**
 * Tests for src/lib/session-reminders.ts (#211): which sessions a daily run
 * reminds, and that daily runs cover every session exactly once.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  reminderWindow,
  reminderKey,
  REMINDER_MIN_LEAD_MS,
  REMINDER_MAX_LEAD_MS,
} from "../src/lib/session-reminders.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe("reminderWindow", () => {
  it("covers sessions starting 12 to 36 hours after the run", () => {
    const now = new Date("2027-01-10T09:00:00Z");
    const { from, to } = reminderWindow(now);
    assert.equal(from.toISOString(), "2027-01-10T21:00:00.000Z");
    assert.equal(to.toISOString(), "2027-01-11T21:00:00.000Z");
  });

  it("is exactly one day wide, so daily runs tile with no gap and no overlap", () => {
    assert.equal(REMINDER_MAX_LEAD_MS - REMINDER_MIN_LEAD_MS, DAY);
    const today = reminderWindow(new Date("2027-01-10T09:00:00Z"));
    const tomorrow = reminderWindow(new Date("2027-01-11T09:00:00Z"));
    assert.equal(today.to.getTime(), tomorrow.from.getTime());
  });

  it("puts any session into exactly one daily run, at least 12h ahead", () => {
    const runs = Array.from({ length: 5 }, (_, i) => new Date(Date.UTC(2027, 0, 10 + i, 9)));
    for (let h = 30; h < 30 + 72; h += 0.5) {
      const startsAt = new Date(Date.UTC(2027, 0, 10, 0) + h * HOUR);
      const hits = runs.filter((now) => {
        const { from, to } = reminderWindow(now);
        return startsAt >= from && startsAt < to;
      });
      assert.equal(hits.length, 1, startsAt.toISOString());
      const lead = startsAt.getTime() - hits[0].getTime();
      assert.ok(lead >= 12 * HOUR && lead < 36 * HOUR);
    }
  });
});

describe("reminderKey", () => {
  it("is stable per session and person, and differs between the two people", () => {
    assert.equal(reminderKey("s1", "u1"), reminderKey("s1", "u1"));
    assert.notEqual(reminderKey("s1", "u1"), reminderKey("s1", "u2"));
    assert.match(reminderKey("s1", "u1"), /^session-reminder:/);
  });
});
