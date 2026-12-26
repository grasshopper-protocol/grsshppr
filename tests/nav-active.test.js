import { test } from "node:test";
import assert from "node:assert/strict";
import { isNavActive } from "../src/lib/nav-active.ts";

test("a section is current on its own page and the pages below it", () => {
  assert.equal(isNavActive("/explore", ["/explore", "/mentor"]), true);
  assert.equal(isNavActive("/mentor/elena", ["/explore", "/mentor"]), true);
  assert.equal(isNavActive("/session/abc", ["/sessions", "/session"]), true);
});

test("a shared prefix alone doesn't make a section current", () => {
  assert.equal(isNavActive("/sessions-archive", ["/sessions"]), false);
  assert.equal(isNavActive("/dashboard", ["/explore", "/mentor"]), false);
  assert.equal(isNavActive("/", ["/dashboard"]), false);
});
