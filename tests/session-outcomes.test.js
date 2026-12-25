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
  EXPIRY_NOTIFY_WINDOW_MS,
  REQUEST_EXPIRY_MS,
  SUPPRESSED,
  baselineTable,
  heldState,
  historyLabel,
  notePreview,
  isRequestExpired,
  parseSinceArg,
  publicHeld,
  requestExpiresAt,
  shouldNotifyExpiry,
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

describe("shouldNotifyExpiry", () => {
  const HOUR = 3_600_000;
  // Starts 30 days out, so it falls due 7 days after it was made
  const madeAgo = (ms) => ({ startsAt: daysFromNow(30), createdAt: new Date(NOW.getTime() - REQUEST_EXPIRY_MS - ms) });

  it("notifies for a request that fell due just now", () => {
    assert.equal(shouldNotifyExpiry(madeAgo(0), NOW), true);
  });

  it("notifies right up to 48 hours after it fell due", () => {
    assert.equal(shouldNotifyExpiry(madeAgo(EXPIRY_NOTIFY_WINDOW_MS), NOW), true);
  });

  it("stays silent once it fell due more than 48 hours ago", () => {
    assert.equal(shouldNotifyExpiry(madeAgo(EXPIRY_NOTIFY_WINDOW_MS + 1), NOW), false);
  });

  it("stays silent for a request from months ago (the first run's backlog)", () => {
    assert.equal(shouldNotifyExpiry({ startsAt: daysFromNow(-60), createdAt: daysFromNow(-62) }, NOW), false);
  });

  it("goes by the start time when that came first", () => {
    assert.equal(shouldNotifyExpiry({ startsAt: new Date(NOW.getTime() - 3 * HOUR), createdAt: daysFromNow(-1) }, NOW), true);
    assert.equal(shouldNotifyExpiry({ startsAt: daysFromNow(-3), createdAt: daysFromNow(-4) }, NOW), false);
  });

  it("doesn't notify for a request that isn't due yet", () => {
    assert.equal(shouldNotifyExpiry({ startsAt: daysFromNow(2), createdAt: NOW }, NOW), false);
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

describe("publicHeld", () => {
  const none = { mentorAnswer: null, mentorRated: false, menteeAnswer: null, menteeRated: false };

  it("counts a session the mentor said Yes to", () => {
    assert.equal(publicHeld({ ...none, mentorAnswer: true }), true);
  });

  it("counts a session the mentor rated", () => {
    assert.equal(publicHeld({ ...none, mentorRated: true }), true);
  });

  it("doesn't count a session the mentor said No to, even if they rated it", () => {
    assert.equal(publicHeld({ ...none, mentorAnswer: false, mentorRated: true }), false);
  });

  it("doesn't change when the mentee privately says No", () => {
    for (const mentor of [{ mentorAnswer: true }, { mentorRated: true }, {}]) {
      const before = publicHeld({ ...none, ...mentor });
      assert.equal(publicHeld({ ...none, ...mentor, menteeAnswer: false }), before);
      assert.equal(publicHeld({ ...none, ...mentor, menteeAnswer: false, menteeRated: true }), before);
    }
  });

  it("ignores the mentee's Yes and rating too: only the mentor's word counts", () => {
    assert.equal(publicHeld({ ...none, menteeAnswer: true, menteeRated: true }), false);
  });

  it("differs from heldState, which listens to both sides", () => {
    assert.equal(heldState({ answers: [true, false], rated: false }), "not_held");
    assert.equal(publicHeld({ ...none, mentorAnswer: true, menteeAnswer: false }), true);
  });
});

describe("summariseBaseline", () => {
  const row = (mentorId, menteeId, status, held = null) => ({ mentorId, menteeId, status, held });

  it("returns nulls rather than dividing by zero when there's no data", () => {
    const b = summariseBaseline([]);
    assert.equal(b.requests, 0);
    assert.equal(b.leftRequestedRate, null);
    assert.equal(b.avgHeldPerActiveMentor, null);
    assert.equal(b.avgHeldPerPair, null);
    assert.equal(b.outcomeResponseRate, null);
  });

  it("counts requests, outcomes, expiries and held sessions", () => {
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
      leftRequested: 7, // includes the cancellation, which either side may have made
      cancelled: 1,
      expired: 1,
      leftRequestedRate: 88, // 7 of the 8 that left "requested" one way or the other
      stillWaiting: 1,
      completed: 5,
      held: 3,
      notHeld: 1,
      unknown: 1,
      outcomeResponseRate: 80, // (3 held + 1 not held) of 5 completed
      pairsWith2PlusHeld: 1, // m1 with a
      mentorsWithRequests: 3,
      mentorsWith1PlusConfirmed: 2, // m1 and m2; m3 never confirmed one
      activeMentors: 2, // m1 and m2
      mentorsWith5PlusHeld: 0,
      avgHeldPerActiveMentor: 1.5,
      avgHeldPerPair: 1.5, // 3 held across m1:a and m2:c
      smallNumbers: true, // only 2 mentors held a session
    });
  });

  it("counts mentors with 5+ held sessions", () => {
    const five = Array.from({ length: 5 }, () => row("m1", "a", "completed", "held"));
    const b = summariseBaseline([...five, row("m2", "b", "completed", "held"), row("m3", "c", "completed", "held")]);
    assert.equal(b.mentorsWith5PlusHeld, 1);
    assert.equal(b.activeMentors, 3);
    assert.equal(b.smallNumbers, false);
  });

  it("flags small numbers when fewer than 3 mentors received requests", () => {
    const b = summariseBaseline([row("m1", "a", "completed", "held"), row("m2", "b", "completed", "held")]);
    assert.equal(b.mentorsWithRequests, 2);
    assert.equal(b.smallNumbers, true);
  });

  it("flags small numbers when 3+ mentors had requests but fewer than 3 held a session", () => {
    const b = summariseBaseline([
      row("m1", "a", "completed", "held"),
      row("m2", "b", "completed", "held"),
      row("m3", "c", "expired"),
    ]);
    assert.equal(b.mentorsWithRequests, 3);
    assert.equal(b.smallNumbers, true);
  });
});

describe("baselineTable", () => {
  const row = (mentorId, menteeId, status, held = null) => ({ mentorId, menteeId, status, held });
  const value = (table, label) => table.find(([l]) => l.startsWith(label))?.[1];
  const big = summariseBaseline([
    row("m1", "a", "completed", "held"),
    row("m1", "a", "completed", "held"),
    row("m2", "b", "completed", "not_held"),
    row("m2", "b", "completed", "held"),
    row("m3", "c", "completed", "held"),
    row("m3", "c", "cancelled"),
    row("m3", "d", "expired"),
  ]);

  it("prints every figure with 3+ mentors", () => {
    const t = baselineTable(big);
    assert.equal(value(t, "Requests"), "7");
    assert.equal(value(t, "Left requested (confirmed, completed, or cancelled by either side)"), "6");
    assert.equal(value(t, "Cancelled"), "1");
    assert.equal(value(t, "Expired unanswered"), "1");
    assert.equal(value(t, "Not held"), "1");
    assert.equal(value(t, "Outcome response rate"), "100%");
    assert.equal(value(t, "Mentors with 1+ confirmed session"), "3");
    assert.equal(value(t, "Mentors with 5+ held sessions"), "0");
    assert.equal(value(t, "Avg held sessions per mentor with 1+ held"), "1.3");
    assert.ok(t.every(([, v]) => v !== SUPPRESSED));
  });

  it("has no median time-to-respond row: nothing records when a mentor answered", () => {
    assert.ok(baselineTable(big).every(([l]) => !/median|time to respond/i.test(l)));
  });

  it("suppresses everything but requests, held and pairs with fewer than 3 mentors", () => {
    const small = summariseBaseline([
      row("m1", "a", "completed", "held"),
      row("m1", "a", "completed", "held"),
      row("m1", "b", "completed", "not_held"),
      row("m2", "c", "expired"),
    ]);
    const t = baselineTable(small);
    assert.equal(value(t, "Requests"), "4");
    assert.equal(value(t, "Held"), "2");
    assert.equal(value(t, "Pairs with 2+ held sessions"), "1");
    for (const label of ["Not held", "Expired unanswered", "Left requested before expiring", "Avg held sessions per mentor"]) {
      assert.equal(value(t, label), SUPPRESSED, label);
    }
    // Nothing left that would let you subtract your way back to them
    const printed = t.filter(([, v]) => v !== SUPPRESSED).map(([l]) => l);
    assert.deepEqual(printed, ["Requests", "Held", "Pairs with 2+ held sessions"]);
    assert.equal(SUPPRESSED, "suppressed (fewer than 3 mentors)");
  });

  it("prints n/a instead of dividing by zero", () => {
    const t = baselineTable({ ...summariseBaseline([]), smallNumbers: false });
    assert.equal(value(t, "Outcome response rate"), "n/a");
    assert.equal(value(t, "Avg held sessions per pair"), "n/a");
  });
});

describe("parseSinceArg", () => {
  it("is null without the argument", () => {
    assert.equal(parseSinceArg([]), null);
    assert.equal(parseSinceArg(["--other"]), null);
  });

  it("reads a UTC date", () => {
    assert.equal(parseSinceArg(["--since=2026-11-01"]).toISOString(), "2026-11-01T00:00:00.000Z");
  });

  it("rejects anything that isn't a real date", () => {
    for (const bad of ["--since", "--since=", "--since=2026-13-01", "--since=2026-02-30", "--since=1 Nov", "--since=2026-11-01T10:00"]) {
      assert.throws(() => parseSinceArg([bad]), /--since must be a date/, bad);
    }
  });
});

describe("historyLabel (#225)", () => {
  it("uses only the viewer's own answer for a completed session", () => {
    assert.equal(historyLabel("completed", true), "held");
    assert.equal(historyLabel("completed", false), "didn't happen");
    assert.equal(historyLabel("completed", null), "completed");
  });

  it("shows any other status as it is", () => {
    assert.equal(historyLabel("cancelled", true), "cancelled");
    assert.equal(historyLabel("expired", null), "expired");
  });
});

describe("notePreview (#225)", () => {
  it("is null for empty notes", () => {
    assert.equal(notePreview(null), null);
    assert.equal(notePreview("  \n\t "), null);
  });

  it("keeps a short note on one line", () => {
    assert.equal(notePreview("Agreed:\n  ship the\tportfolio"), "Agreed: ship the portfolio");
  });

  it("cuts a long note with an ellipsis, within the limit", () => {
    const out = notePreview("word ".repeat(100), 20);
    assert.ok(out.length <= 20);
    assert.ok(out.endsWith("…"));
  });
});
