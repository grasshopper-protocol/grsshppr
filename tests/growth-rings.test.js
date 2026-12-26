import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ringPath,
  maxExtent,
  visibleRingCount,
  glyphRings,
  heroRings,
  MAX_GLYPH_RINGS,
  HERO_GAPS,
} from "../src/lib/growth-rings.ts";

/** Every x/y pair in a path, to check it stays inside its box. */
function points(d) {
  return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

function inside(rings, size) {
  return rings.every((ring) => points(ring.d).every(([x, y]) => x >= 0 && y >= 0 && x <= size && y <= size));
}

test("a ring is one closed path, and the same input always draws the same ring", () => {
  const d = ringPath(50, 50, 20, 1);
  assert.match(d, /^M/);
  assert.match(d, /Z$/);
  assert.equal(d, ringPath(50, 50, 20, 1));
  assert.notEqual(d, ringPath(50, 50, 20, 2), "the seed changes the shape");
});

test("a ring never reaches further than maxExtent says", () => {
  for (const seed of [0, 1, 2.5, 7]) {
    const reach = Math.max(...points(ringPath(0, 0, 100, seed)).map(([x, y]) => Math.hypot(x, y)));
    assert.ok(reach <= maxExtent(100) + 0.1, `seed ${seed} reached ${reach}`);
  }
});

test("one ring per held session, capped so a glyph stays readable", () => {
  assert.equal(visibleRingCount(0), 0);
  assert.equal(visibleRingCount(3), 3);
  assert.equal(visibleRingCount(2.7), 2);
  assert.equal(visibleRingCount(120), MAX_GLYPH_RINGS);
  assert.equal(visibleRingCount(-1), 0);
  assert.equal(visibleRingCount(Number.NaN), 0);
});

test("no held sessions means no rings, and a zero-size glyph draws nothing", () => {
  assert.deepEqual(glyphRings(0, 24), []);
  assert.deepEqual(glyphRings(3, 0), []);
});

test("only the outermost ring is the newest", () => {
  const rings = glyphRings(4, 28);
  assert.equal(rings.length, 4);
  assert.deepEqual(rings.map((r) => r.newest), [false, false, false, true]);
});

test("glyph rings stay inside their box at every count and size", () => {
  for (const size of [20, 24, 28, 32, 64]) {
    for (let n = 1; n <= MAX_GLYPH_RINGS + 2; n++) {
      assert.ok(inside(glyphRings(n, size), size), `${n} rings escaped a ${size}px glyph`);
    }
  }
});

test("the hero draws every year, newest outermost, inside its box", () => {
  const rings = heroRings(600);
  assert.equal(rings.length, HERO_GAPS.length);
  assert.equal(rings.at(-1).newest, true);
  assert.equal(rings.filter((r) => r.newest).length, 1);
  assert.ok(inside(rings, 600));
  assert.deepEqual(heroRings(0), []);
});
