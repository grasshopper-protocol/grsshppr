/**
 * Tests for src/lib/email-time.ts — session times in emails are shown in the
 * recipient's time zone, falling back to an explicit UTC.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatEmailDateTime } from "../src/lib/email-time.js";

const ISO = "2026-12-14T02:00:00.000Z";

describe("formatEmailDateTime", () => {
  it("renders in the recipient's zone with a zone label", () => {
    assert.equal(formatEmailDateTime(ISO, "Asia/Singapore"), "Mon, Dec 14, 10:00 AM GMT+8");
  });

  it("can move the date across midnight", () => {
    assert.equal(formatEmailDateTime(ISO, "America/Los_Angeles"), "Sun, Dec 13, 6:00 PM PST");
  });

  it("falls back to UTC when no zone is known", () => {
    assert.equal(formatEmailDateTime(ISO), "Mon, Dec 14, 2:00 AM UTC");
    assert.equal(formatEmailDateTime(ISO, null), "Mon, Dec 14, 2:00 AM UTC");
    assert.equal(formatEmailDateTime(ISO, ""), "Mon, Dec 14, 2:00 AM UTC");
  });

  it("falls back to UTC for an invalid zone instead of throwing", () => {
    assert.equal(formatEmailDateTime(ISO, "Not/AZone"), "Mon, Dec 14, 2:00 AM UTC");
  });
});
