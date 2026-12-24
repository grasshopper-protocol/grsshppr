import { db } from "@/lib/db";
import { sessionFeedback, sessionOutcomes, sessions } from "@/lib/db/schema";
import { heldState, summariseBaseline, type Baseline, type BaselineSession } from "@/lib/session-outcomes";

/**
 * The baseline counts for #230: read-only, aggregates only. Ids are used to
 * join and group in memory and never leave this function.
 */
export async function getBaseline(): Promise<Baseline> {
  const [all, answers, rated] = await Promise.all([
    db
      .select({ id: sessions.id, mentorId: sessions.mentorId, menteeId: sessions.menteeId, status: sessions.status })
      .from(sessions),
    db.select({ sessionId: sessionOutcomes.sessionId, held: sessionOutcomes.held }).from(sessionOutcomes),
    db.selectDistinct({ sessionId: sessionFeedback.sessionId }).from(sessionFeedback),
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
