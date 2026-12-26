import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeContributors, isBot } from "../src/lib/contributors.ts";

const person = (login, contributions) => ({
  login, contributions, type: "User",
  avatar_url: `https://avatars.githubusercontent.com/u/${login}`,
  html_url: `https://github.com/${login}`,
});

test("people only, most contributions first, ties by name", () => {
  const { top, total } = summarizeContributors([
    person("b", 2), { ...person("dependabot[bot]", 34), type: "Bot" }, person("a", 217), person("c", 2),
  ]);
  assert.deepEqual(top.map((c) => c.login), ["a", "b", "c"]);
  assert.equal(total, 3);
});

test("caps the avatars but counts everyone", () => {
  const raw = Array.from({ length: 12 }, (_, i) => person(`p${i}`, 20 - i));
  const { top, total } = summarizeContributors(raw, 8);
  assert.equal(top.length, 8);
  assert.equal(total, 12);
});

test("bots are spotted by type or by a [bot] login", () => {
  assert.equal(isBot({ login: "github-actions[bot]", type: "User" }), true);
  assert.equal(isBot({ login: "renovate", type: "Bot" }), true);
  assert.equal(isBot({ login: "natos", type: "User" }), false);
});

test("anything unexpected gives an empty list instead of throwing", () => {
  assert.deepEqual(summarizeContributors({ message: "API rate limit exceeded" }), { top: [], total: 0 });
  assert.deepEqual(summarizeContributors(null), { top: [], total: 0 });
  assert.deepEqual(summarizeContributors([{ type: "Anonymous", contributions: 3 }]), { top: [], total: 0 });
});
