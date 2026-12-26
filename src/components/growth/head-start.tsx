import { ringPath } from "@/lib/growth-rings";
import { cn } from "@/lib/utils";

const MENTOR_GAPS = [22, 20, 26, 18, 24, 21, 27, 19];
const MENTEE_GAPS = [16, 18, 20];

function rings(cx: number, cy: number, gaps: number[], seed: number, amp: number) {
  let r = 4;
  return gaps.map((gap, i) => ringPath(cx, cy, (r += gap), seed + i * 0.6, amp));
}

/**
 * Homepage "For mentors" illustration (#289): a mentor's many rings beside a
 * mentee's few, the mentee's newest in green. Decorative; the caption below it
 * carries the meaning.
 */
export function HeadStart({ className }: { className?: string }) {
  const mentor = rings(222, 220, MENTOR_GAPS, 1.5, 1);
  const mentee = rings(420, 230, MENTEE_GAPS, 2.7, 1.2);
  return (
    <figure className={cn("m-0", className)}>
      <svg viewBox="0 0 560 440" fill="none" aria-hidden="true" className="block h-auto w-full">
        {mentor.map((d, i) => (
          <path key={`m${i}`} d={d} className="stroke-border" strokeWidth={1.5} />
        ))}
        {mentee.map((d, i) => (
          <path
            key={`e${i}`}
            d={d}
            className={i === mentee.length - 1 ? "stroke-growth-ring-new" : "stroke-growth-ring"}
            strokeWidth={i === mentee.length - 1 ? 2.2 : 1.5}
          />
        ))}
        <circle cx={222} cy={220} r={4} className="fill-muted-foreground" />
        <circle cx={420} cy={230} r={3.5} className="fill-growth-ring-new" />
      </svg>
      <figcaption className="mx-auto mt-1 flex max-w-sm justify-between text-sm text-muted-foreground">
        <span>Years of experience</span>
        <span className="font-medium text-success-text">A head start</span>
      </figcaption>
    </figure>
  );
}
