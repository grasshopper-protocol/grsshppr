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

/** The homepage's closing line: a seed on the left grows into a sprout mid-page. */
export function SeedlineWide({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 160"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
      aria-hidden="true"
      className={cn("block h-40 w-full", className)}
    >
      <circle cx={96} cy={130} r={5} className="fill-growth-ring-new" />
      <path
        d="M96 130 C 300 130, 560 130, 688 130 C 710 130, 720 122, 720 104 C 720 80, 720 60, 720 40"
        className="stroke-growth-ring-new"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <path d="M720 130 C 900 130, 1150 131, 1440 130" className="stroke-border" strokeWidth={1.5} strokeLinecap="round" />
      <path
        d="M720 66 C 702 42, 668 36, 648 42 C 658 64, 690 76, 720 66 Z"
        className="fill-growth-ring stroke-growth-ring-new"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path
        d="M720 46 C 738 20, 774 12, 798 20 C 786 46, 752 56, 720 46 Z"
        className="fill-success-subtle stroke-growth-ring-new"
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </svg>
  );
}
