import { gte, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessionFeedback, sessionOutcomes, sessions } from "@/lib/db/schema";
import { heldState, summariseBaseline, type Baseline, type BaselineSession } from "@/lib/session-outcomes";

/**
 * The baseline counts for #230: read-only, aggregates only. Ids are used to
 * join and group in memory and never leave this function. With `since`, only
 * sessions starting on or after it are counted.
 *
 * "Held" here is heldState(): either side's answer counts. This is a private
 * aggregate, unlike the public profile count (publicHeld()).
 */
export async function getBaseline({ since }: { since?: Date | null } = {}): Promise<Baseline> {
  const all = await db
    .select({ id: sessions.id, mentorId: sessions.mentorId, menteeId: sessions.menteeId, status: sessions.status })
    .from(sessions)
    .where(since ? gte(sessions.startsAt, since) : undefined);
  const completedIds = all.filter((s) => s.status === "completed").map((s) => s.id);
  const [answers, rated] =
    completedIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({ sessionId: sessionOutcomes.sessionId, held: sessionOutcomes.held })
            .from(sessionOutcomes)
            .where(inArray(sessionOutcomes.sessionId, completedIds)),
          db
            .selectDistinct({ sessionId: sessionFeedback.sessionId })
            .from(sessionFeedback)
            .where(inArray(sessionFeedback.sessionId, completedIds)),
        ]);

  const answersBySession = new Map<string, boolean[]>();
  for (const a of answers) answersBySession.set(a.sessionId, [...(answersBySession.get(a.sessionId) ?? []), a.held]);
  const ratedIds = new Set(rated.map((r) => r.sessionId));

  const rows: BaselineSession[] = all.map((s) => ({
    mentorId: s.mentorId,
    menteeId: s.menteeId,
    status: s.status,
    held:
      s.status === "completed"
        ? heldState({ answers: answersBySession.get(s.id) ?? [], rated: ratedIds.has(s.id) })
        : null,
  }));
  return summariseBaseline(rows);
}
