/**
 * Tests for src/lib/session-outcomes.ts (#230, ADR-0025)
 *
 * Unanswered requests expire at their start time or after 7 days, whichever
 * comes first. A session counts as held only when someone said Yes or rated
 * it and nobody said No. The baseline reports counts, never identities.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  REQUEST_EXPIRY_MS,
  heldState,
  isRequestExpired,
  requestExpiresAt,
  summariseBaseline,
} from "../src/lib/session-outcomes.js";

const NOW = new Date("2026-12-24T09:00:00Z");
const daysFromNow = (d) => new Date(NOW.getTime() + d * 86_400_000);

describe("requestExpiresAt", () => {
  it("is the start time when the session starts within 7 days of the request", () => {
    const startsAt = daysFromNow(2);
    assert.deepEqual(requestExpiresAt({ startsAt, createdAt: NOW }), startsAt);
  });

  it("is 7 days after the request when the session starts later", () => {
    const at = requestExpiresAt({ startsAt: daysFromNow(30), createdAt: NOW });
    assert.equal(at.getTime(), NOW.getTime() + REQUEST_EXPIRY_MS);
  });
});

describe("isRequestExpired", () => {
  const request = { status: "requested", startsAt: daysFromNow(3), createdAt: daysFromNow(-1) };

  it("keeps a fresh request open", () => {
    assert.equal(isRequestExpired(request, NOW), false);
  });

  it("expires a request once its start time arrives", () => {
    assert.equal(isRequestExpired(request, daysFromNow(3)), true);
  });

  it("expires a request on the dot of 7 days", () => {
    const r = { ...request, startsAt: daysFromNow(60), createdAt: daysFromNow(-7) };
    assert.equal(isRequestExpired(r, NOW), true);
  });

  it("keeps a request open one millisecond before 7 days", () => {
    const r = { ...request, startsAt: daysFromNow(60), createdAt: new Date(NOW.getTime() - REQUEST_EXPIRY_MS + 1) };
    assert.equal(isRequestExpired(r, NOW), false);
  });

  it("never expires a session that isn't a pending request", () => {
    for (const status of ["confirmed", "completed", "cancelled", "expired"]) {
      assert.equal(isRequestExpired({ ...request, status, startsAt: daysFromNow(-1) }, NOW), false, status);
    }
  });
});

describe("heldState", () => {
  it("is unknown with no answers and no rating", () => {
    assert.equal(heldState({ answers: [], rated: false }), "unknown");
  });

  it("is held when someone said Yes", () => {
    assert.equal(heldState({ answers: [true], rated: false }), "held");
  });

  it("is held when someone rated it without answering", () => {
    assert.equal(heldState({ answers: [], rated: true }), "held");
  });

  it("is not held when someone said No", () => {
    assert.equal(heldState({ answers: [false], rated: false }), "not_held");
  });

  it("lets a No win over the other person's Yes and rating", () => {
    assert.equal(heldState({ answers: [true, false], rated: true }), "not_held");
  });
});

describe("summariseBaseline", () => {
  const row = (mentorId, menteeId, status, held = null) => ({ mentorId, menteeId, status, held });

  it("returns nulls rather than dividing by zero when there's no data", () => {
    const b = summariseBaseline([]);
    assert.equal(b.requests, 0);
    assert.equal(b.answerRate, null);
    assert.equal(b.avgHeldPerActiveMentor, null);
    assert.equal(b.avgHeldPerPair, null);
  });

  it("counts requests, answers, expiries and held sessions", () => {
    const b = summariseBaseline([
      row("m1", "a", "completed", "held"),
      row("m1", "a", "completed", "held"),
      row("m1", "b", "completed", "not_held"),
      row("m1", "b", "completed", "unknown"),
      row("m2", "c", "completed", "held"),
      row("m2", "c", "cancelled"),
      row("m2", "d", "confirmed"),
      row("m3", "e", "expired"),
      row("m3", "f", "requested"),
    ]);
    assert.deepEqual(b, {
      requests: 9,
      answered: 7,
      answerRate: 88, // 7 of the 8 that were decided one way or the other
      expired: 1,
      stillWaiting: 1,
      completed: 5,
      held: 3,
      notHeld: 1,
      unknown: 1,
      pairsWith2PlusHeld: 1, // m1 with a
      activeMentors: 2, // m1 and m2
      avgHeldPerActiveMentor: 1.5,
      avgHeldPerPair: 1.5, // 3 held across m1:a and m2:c
    });
  });
});
