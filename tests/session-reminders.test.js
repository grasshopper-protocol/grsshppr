/**
 * Tests for src/lib/session-reminders.ts (#211): which sessions a daily run
 * reminds, and that daily runs cover every session at least once, even when
 * the cron fires late in its hour. (Never twice is the notifications ledger's
 * job: see integration/session-reminders.test.mjs.)
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  reminderWindow,
  reminderKey,
  reminderSubject,
  REMINDER_MIN_LEAD_MS,
  REMINDER_MAX_LEAD_MS,
} from "../src/lib/session-reminders.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe("reminderWindow", () => {
  it("covers sessions starting 12 to 38 hours after the run", () => {
    const now = new Date("2027-01-10T09:00:00Z");
    const { from, to } = reminderWindow(now);
    assert.equal(from.toISOString(), "2027-01-10T21:00:00.000Z");
    assert.equal(to.toISOString(), "2027-01-11T23:00:00.000Z");
  });

  it("overlaps the next daily run by 2 hours", () => {
    assert.equal(REMINDER_MAX_LEAD_MS - REMINDER_MIN_LEAD_MS, DAY + 2 * HOUR);
    const today = reminderWindow(new Date("2027-01-10T09:00:00Z"));
    const tomorrow = reminderWindow(new Date("2027-01-11T09:00:00Z"));
    assert.equal(today.to.getTime() - tomorrow.from.getTime(), 2 * HOUR);
  });

  /** Runs in [from, to) covering `startsAt`. */
  const covering = (runs, startsAt) =>
    runs.filter((now) => {
      const { from, to } = reminderWindow(now);
      return startsAt >= from && startsAt < to;
    });

  it("puts any session into at least one daily run, 12–38h ahead", () => {
    const runs = Array.from({ length: 5 }, (_, i) => new Date(Date.UTC(2027, 0, 10 + i, 9)));
    for (let h = 30; h < 30 + 72; h += 0.5) {
      const startsAt = new Date(Date.UTC(2027, 0, 10, 0) + h * HOUR);
      const hits = covering(runs, startsAt);
      assert.ok(hits.length >= 1, startsAt.toISOString());
      for (const run of hits) {
        const lead = startsAt.getTime() - run.getTime();
        assert.ok(lead >= 12 * HOUR && lead < 38 * HOUR);
      }
    }
  });

  it("leaves no gap when the cron fires anywhere in its hour", () => {
    // Worst case: one run at 09:00, the next at 09:59 the day after, and so on.
    const runs = Array.from({ length: 5 }, (_, i) => new Date(Date.UTC(2027, 0, 10 + i, 9, i % 2 ? 59 : 0)));
    for (let m = 0; m < 72 * 60; m += 7) {
      const startsAt = new Date(runs[0].getTime() + 12 * HOUR + m * 60_000);
      assert.ok(covering(runs, startsAt).length >= 1, startsAt.toISOString());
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

describe("reminderSubject", () => {
  it("names the time in the recipient's zone and the partner", () => {
    assert.equal(
      reminderSubject("Ana", new Date("2027-01-11T14:00:00Z"), "Asia/Singapore"),
      "Coming up Mon, Jan 11, 10:00 PM GMT+8: your session with Ana"
    );
  });

  it("falls back to UTC without a zone and accepts an ISO string", () => {
    assert.equal(
      reminderSubject("Ana", "2027-01-11T14:00:00.000Z", null),
      "Coming up Mon, Jan 11, 2:00 PM UTC: your session with Ana"
    );
  });
});
