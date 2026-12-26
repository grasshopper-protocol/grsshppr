import type { CSSProperties } from "react";
import { heroRings } from "@/lib/growth-rings";
import { cn } from "@/lib/utils";

const SIZE = 600;

// Irregular growth: spurts and pauses, each ring at its own pace and breath.
// The newest (outermost) ring lands last.
const DELAY = [0.1, 0.42, 0.55, 1.05, 1.18, 1.62, 2.1, 2.75];
const GROW = [0.7, 1.1, 0.6, 1.4, 0.8, 1.0, 0.9, 1.6];
const BREATHE = [5.2, 7.4, 6.1, 8.3, 4.7, 6.8, 7.9, 9.5];
const BREATH = [1.01, 1.025, 1.012, 1.03, 1.008, 1.02, 1.015, 1.022];

/**
 * The public pages' growth rings (#289): a sprout at the pith and eight years
 * around it. Decorative, so it's hidden from screen readers; pair it with a
 * visible caption. Motion stops under prefers-reduced-motion (globals.css).
 */
export function GrowthRings({
  animated = true,
  className,
}: {
  animated?: boolean;
  className?: string;
}) {
  const rings = heroRings(SIZE);
  const c = SIZE / 2;
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      fill="none"
      aria-hidden="true"
      className={cn("block h-auto w-full", className)}
    >
      {rings.map((ring, i) => (
        <path
          key={i}
          d={ring.d}
          className={cn(
            ring.newest ? "stroke-growth-ring-new" : i % 2 === 0 ? "stroke-growth-ring" : "stroke-border",
            animated && "growth-ring-animated",
          )}
          strokeWidth={ring.newest ? 2.4 : 1.5}
          style={
            animated
              ? ({
                  "--ring-delay": `${DELAY[i]}s`,
                  "--ring-grow": `${GROW[i]}s`,
                  "--ring-breathe": `${BREATHE[i]}s`,
                  "--ring-breath": BREATH[i],
                } as CSSProperties)
              : undefined
          }
        />
      ))}
      <circle cx={c} cy={c} r={4} className="fill-growth-ring-new" />
      <path
        d={`M${c} ${c} V ${c - 26} M${c} ${c - 18} c0-10 8-15 18-15 0 10-8 15-18 15z M${c} ${c - 12} c0-8-6-12-14-12 0 8 6 12 14 12z`}
        className={cn("stroke-growth-ring-new fill-success-subtle", animated && "growth-sprout-animated")}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
