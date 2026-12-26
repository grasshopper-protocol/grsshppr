/**
 * Growth rings (#289): the geometry behind Grsshppr's ring motif.
 *
 * In the app a ring stands for one held session (#230), newest outermost, like
 * a tree. On public pages the same rings tell the story. Everything here is
 * pure and deterministic, so the server render and the client render match.
 */

export interface Ring {
  /** SVG path data for one closed, organic ring. */
  d: string;
  /** The newest ring: drawn in the growth colour, everything else stays quiet. */
  newest: boolean;
}

/** Above this a glyph would turn to mush at 20–32 px; the number is in text beside it. */
export const MAX_GLYPH_RINGS = 7;

/** Gaps between the hero's rings: good and lean years, never a steady ripple. */
export const HERO_GAPS = [16, 31, 21, 38, 14, 27, 35, 22] as const;

const POINTS = 96;
const STRETCH_X = 1.06;
const STRETCH_Y = 0.94;
/** Largest sum of the sine nudges below, so a ring never leaves its box. */
const WOBBLE = 0.05 + 0.035 + 0.025 + 0.012;

/** How far a ring of radius r can reach from its centre, wobble included. */
export function maxExtent(r: number, amp = 1): number {
  return r * STRETCH_X * (1 + WOBBLE * amp);
}

/** One organic closed ring: a circle nudged by slow sine waves. `seed` varies its shape. */
export function ringPath(cx: number, cy: number, r: number, seed: number, amp = 1): string {
  const parts: string[] = [];
  for (let i = 0; i <= POINTS; i++) {
    const t = (i / POINTS) * Math.PI * 2;
    const w =
      1 +
      amp *
        (0.05 * Math.sin(3 * t + seed) +
          0.035 * Math.sin(5 * t + seed * 1.7) +
          0.025 * Math.sin(2 * t - seed) +
          0.012 * Math.sin(9 * t + seed * 2.3));
    const x = cx + Math.cos(t) * r * w * STRETCH_X;
    const y = cy + Math.sin(t) * r * w * STRETCH_Y;
    parts.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `${parts.join(" ")} Z`;
}

/** A whole number of rings to draw, from any count a caller hands in. */
export function visibleRingCount(count: number): number {
  if (!Number.isFinite(count) || count < 1) return 0;
  return Math.min(Math.floor(count), MAX_GLYPH_RINGS);
}

/**
 * Rings for a small glyph of `size` px: one per held session up to
 * MAX_GLYPH_RINGS, evenly spaced, newest outermost, always inside the box.
 */
export function glyphRings(count: number, size: number): Ring[] {
  const n = visibleRingCount(count);
  if (n === 0 || size <= 0) return [];
  const c = size / 2;
  const amp = 0.7;
  const pad = 1; // half the stroke, so the outer ring's line isn't cut off
  const outer = (c - pad) / maxExtent(1, amp);
  const inner = outer * 0.25;
  return Array.from({ length: n }, (_, i) => {
    const r = n === 1 ? outer : inner + ((outer - inner) * (i + 1)) / n;
    return { d: ringPath(c, c, r, 1.8 + i * 0.6, amp), newest: i === n - 1 };
  });
}

/** The hero's rings in a `size` × `size` box: uneven gaps, newest outermost, scaled to fit. */
export function heroRings(size: number): Ring[] {
  if (size <= 0) return [];
  const c = size / 2;
  let r = 40;
  const radii = HERO_GAPS.map((gap) => (r += gap));
  const scale = (c - 2) / maxExtent(radii[radii.length - 1]);
  return radii.map((radius, i) => ({
    d: ringPath(c, c, radius * scale, 1 + i * 0.6),
    newest: i === radii.length - 1,
  }));
}
