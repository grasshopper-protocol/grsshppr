import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { safeJson, uuidParam, rateLimit } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { sessionFeedback, sessionOutcomes } from "@/lib/db/schema";
import { getSessionById } from "@/core/booking/queries";
import { resolveNotification } from "@/core/notifications/queries";
import { FEEDBACK_PROMPT_TYPE, feedbackState } from "@/lib/feedback-prompts";

const outcomeSchema = z.object({ held: z.boolean() });

type Params = Promise<{ id: string }>;

/**
 * A participant's answer to "Did this session happen?" (#230, ADR-0025).
 * Open on the same terms as feedback (ADR-0018): a completed session, inside
 * the feedback window, with both people still here. One answer per person.
 */
export async function POST(request: NextRequest, { params }: { params: Params }) {
  const limited = rateLimit(request, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const { id } = await params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const { data: body, error } = await safeJson(request);
  if (error) return error;
  const parsed = outcomeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await getSessionById(id);
  if (!existing) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (existing.mentorId !== userId && existing.menteeId !== userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // A rating already says it happened; don't let a later No contradict it.
  const [rated] = await db
    .select({ id: sessionFeedback.id })
    .from(sessionFeedback)
    .where(and(eq(sessionFeedback.sessionId, id), eq(sessionFeedback.userId, userId)))
    .limit(1);
  const state = feedbackState({
    status: existing.status,
    endsAt: existing.endsAt,
    partnerId: existing.mentorId === userId ? existing.menteeId : existing.mentorId,
    hasGiven: Boolean(rated),
    now: new Date(),
  });
  if (state !== "open") {
    return NextResponse.json({ error: "This session can't be answered for" }, { status: 400 });
  }

  // One answer per person, enforced by the database: a repeat inserts nothing.
  const [outcome] = await db
    .insert(sessionOutcomes)
    .values({ id: crypto.randomUUID(), sessionId: id, userId, held: parsed.data.held })
    .onConflictDoNothing()
    .returning({ held: sessionOutcomes.held });
  if (!outcome) return NextResponse.json({ error: "Already answered" }, { status: 409 });

  // "No" ends the prompt: there's nothing to rate. "Yes" leads on to the rating.
  if (!outcome.held) await resolveNotification(id, FEEDBACK_PROMPT_TYPE, userId);

  return NextResponse.json({ outcome }, { status: 201 });
}
