import { runTransitionEffects } from "@/core/booking/transition-effects";
import { drainCalendar } from "@/modules/calendar/drain";
import type { CancelledSession } from "@/core/safety/queries";

/**
 * After a block or a hide commits: sync calendars, then send the normal
 * "session cancelled" notice for each session, with no reason (RFC-0018 §2).
 * Run inside `after()` from a route, or awaited from the operator script.
 */
export async function runCancellationEffects(cancelled: CancelledSession[], actorId: string) {
  for (const s of cancelled) {
    try {
      await drainCalendar({ sessionId: s.id }); // time-boxed; never throws
    } finally {
      await runTransitionEffects({ session: s, to: "cancelled", actorId });
    }
  }
}
