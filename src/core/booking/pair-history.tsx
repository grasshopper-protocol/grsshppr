import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui/badge";
import { historyLabelVariant } from "@/lib/status-badge";
import type { PairHistoryItem } from "@/core/booking/queries";
import { RingGlyph } from "@/components/growth/ring-glyph";

/**
 * "Your sessions with {name}" on a session page (#225): the pair's other
 * sessions, newest first, so either of them can pick up where they left off.
 * Shows only what both can already open on each session.
 */
export function PairHistory({
  sessionId,
  partnerName,
  items,
  total,
  held = 0,
  showingAll,
}: {
  sessionId: string;
  partnerName: string;
  items: PairHistoryItem[];
  total: number;
  /** Other sessions with this partner the viewer says were held: one ring each (#289). */
  held?: number;
  showingAll: boolean;
}) {
  if (total === 0) return null;

  return (
    <section aria-labelledby="pair-history">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pair-history" className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Your sessions with {partnerName}
        </h2>
        {held > 0 && (
          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-muted-foreground">
            <RingGlyph count={held} size={22} />
            {held} held
          </span>
        )}
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((s) => (
          <li key={s.id}>
            <Link
              href={`/session/${s.id}`}
              className="block rounded-md border border-border bg-card p-3 text-sm transition-colors hover:bg-muted/50"
            >
              <div className="flex items-center justify-between gap-2">
                <LocalTime value={s.startsAt} options={{ month: "short", day: "numeric", year: "numeric" }} />
                <Badge variant={historyLabelVariant(s.label)}>{s.label}</Badge>
              </div>
              {s.goals.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">Goals: {s.goals.join(", ")}</p>
              )}
              <p className="mt-1 text-muted-foreground">{s.notePreview ?? "No notes."}</p>
            </Link>
          </li>
        ))}
      </ul>
      {!showingAll && total > items.length && (
        <Link
          href={`/session/${sessionId}?history=all#pair-history`}
          className="mt-3 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Show all {total}
        </Link>
      )}
    </section>
  );
}
