/**
 * Tests for src/lib/video-link.ts (#211, ADR-0026): what a mentor can save as
 * their own video link.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseVideoUrl, VIDEO_URL_MAX_LENGTH } from "../src/lib/video-link.ts";

describe("parseVideoUrl", () => {
  it("accepts an https link, trimmed", () => {
    assert.deepEqual(parseVideoUrl("  https://zoom.us/j/123?pwd=abc  "), { ok: true, value: "https://zoom.us/j/123?pwd=abc" });
  });

  it("treats empty, blank, null and undefined as no link", () => {
    for (const input of ["", "   ", null, undefined]) {
      assert.deepEqual(parseVideoUrl(input), { ok: true, value: null });
    }
  });

  it("refuses a link that isn't https", () => {
    for (const input of ["http://zoom.us/j/1", "javascript:alert(1)", "ftp://x.example"]) {
      const r = parseVideoUrl(input);
      assert.equal(r.ok, false, input);
      assert.match(r.error, /https:\/\//);
    }
  });

  it("refuses a scheme-less address, and says to start with https://", () => {
    for (const input of ["zoom.us/j/123", "meet.google.com/abc-defg-hij", "www.example.com"]) {
      const r = parseVideoUrl(input);
      assert.equal(r.ok, false, input);
      assert.match(r.error, /doesn't look like a link/);
      assert.match(r.error, /https:\/\//);
    }
  });

  it("refuses a link over the length limit, and accepts one at it", () => {
    const base = "https://meet.example/";
    const atLimit = base + "a".repeat(VIDEO_URL_MAX_LENGTH - base.length);
    assert.equal(parseVideoUrl(atLimit).ok, true);
    const r = parseVideoUrl(atLimit + "a");
    assert.equal(r.ok, false);
    assert.match(r.error, /too long/);
  });
});
