import { cn } from "@/lib/utils";

/**
 * A seed on a line, about to sprout (#289). Used for empty states and to close
 * the homepage: nothing to show yet is the start of growth, not a dead end.
 * Decorative only; the heading next to it carries the meaning.
 */
export function Seedline({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 90"
      fill="none"
      aria-hidden="true"
      className={cn("block h-auto w-full", className)}
    >
      <path
        d="M8 82 C 40 82, 52 82, 58 82 C 60 82, 60 78, 60 72 V 34"
        className="stroke-growth-ring-new"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <path d="M60 82 C 80 82, 100 82, 114 82" className="stroke-border" strokeWidth={1.5} strokeLinecap="round" />
      <circle cx={8} cy={82} r={3} className="fill-growth-ring-new" />
      <path
        d="M60 52 C 48 36, 30 32, 20 36 C 26 50, 44 58, 60 52 Z"
        className="fill-growth-ring stroke-growth-ring-new"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path
        d="M60 38 C 72 20, 92 14, 106 20 C 98 38, 78 44, 60 38 Z"
        className="fill-success-subtle stroke-growth-ring-new"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </svg>
  );
}
