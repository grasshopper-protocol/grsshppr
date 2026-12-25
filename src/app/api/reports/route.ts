import { NextRequest, NextResponse, after } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { safeJson, rateLimit } from "@/lib/api-utils";
import { REPORT_DETAILS_MAX, REPORT_REASON_VALUES } from "@/lib/safety";
import { blockUser, createReport } from "@/core/safety/queries";
import { runCancellationEffects } from "@/core/safety/effects";
import { notifyOperatorOfReport } from "@/core/safety/report-notify";

const reportSchema = z.object({
  reportedId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  reason: z.enum(REPORT_REASON_VALUES),
  details: z.string().max(REPORT_DETAILS_MAX).optional(),
  alsoBlock: z.boolean().optional(),
});

// Report someone (#231, RFC-0018 §1). The reported person is never told.
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: body, error } = await safeJson(request);
  if (error) return error;
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { alsoBlock, ...input } = parsed.data;
  const now = new Date();
  const result = await createReport({ reporterId: session.user.id, ...input }, now);
  if (!result.ok) {
    if (result.reason === "limit") {
      return NextResponse.json(
        { error: "You've sent several reports today, so we can't take another yet. If you're in danger, contact your local emergency services." },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: "You can't report this person." }, { status: result.reason === "self" ? 400 : 404 });
  }

  // Blocking is the reporter's own choice, made in the same form
  const blocked = alsoBlock ? await blockUser(session.user.id, input.reportedId, now) : null;

  after(async () => {
    await notifyOperatorOfReport({
      id: result.id,
      reporterId: session.user.id,
      reportedId: input.reportedId,
      sessionId: result.sessionId,
      reason: input.reason,
      details: input.details,
      createdAt: now,
    });
    if (blocked?.ok) await runCancellationEffects(blocked.cancelled, session.user.id);
  });

  return NextResponse.json({ ok: true, blocked: !!blocked?.ok });
}
