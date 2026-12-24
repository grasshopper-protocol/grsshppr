/**
 * Tests for src/lib/auth-secret.ts (#190): the app refuses to run with a
 * missing or short BETTER_AUTH_SECRET instead of signing with a weak key.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateAuthSecret, MIN_AUTH_SECRET_LENGTH } from "../src/lib/auth-secret.js";

describe("validateAuthSecret", () => {
  it("returns a secret of at least 32 characters", () => {
    const secret = "a".repeat(MIN_AUTH_SECRET_LENGTH);
    assert.equal(validateAuthSecret(secret), secret);
  });

  it("refuses a missing secret, saying how to make one", () => {
    assert.throws(() => validateAuthSecret(undefined), /BETTER_AUTH_SECRET is not set.*openssl rand -base64 32/s);
  });

  it("refuses an empty or blank secret", () => {
    assert.throws(() => validateAuthSecret(""), /not set/);
    assert.throws(() => validateAuthSecret("   "), /not set/);
  });

  it("refuses a short secret, saying its length", () => {
    assert.throws(() => validateAuthSecret("a".repeat(31)), /too short \(31 characters; at least 32 needed\)/);
  });

  it("ignores surrounding whitespace, a common copy-paste slip", () => {
    const secret = "b".repeat(40);
    assert.equal(validateAuthSecret(`  ${secret}\n`), secret);
  });
});
