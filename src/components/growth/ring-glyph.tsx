import { glyphRings, MAX_GLYPH_RINGS } from "@/lib/growth-rings";
import { cn } from "@/lib/utils";

/**
 * One ring per held session, newest outermost in green (#289). Decorative only:
 * always put the number it stands for in text beside it. With no sessions it
 * shows just the seed at the centre.
 */
export function RingGlyph({
  count,
  size = 24,
  className,
}: {
  count: number;
  size?: number;
  className?: string;
}) {
  const rings = glyphRings(count, size);
  const c = size / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      aria-hidden="true"
      data-rings={rings.length}
      data-capped={count > MAX_GLYPH_RINGS || undefined}
      className={cn("shrink-0", className)}
    >
      {rings.map((ring, i) => (
        <path
          key={i}
          d={ring.d}
          className={ring.newest ? "stroke-growth-ring-new" : "stroke-growth-ring"}
          strokeWidth={ring.newest ? 1.6 : 1.2}
        />
      ))}
      <circle cx={c} cy={c} r={Math.max(1.4, size * 0.05)} className="fill-growth-ring-new" />
    </svg>
  );
}
