import { NextRequest, NextResponse, after } from "next/server";
import { verifyEmailAction } from "@/lib/email-tokens";
import { getSessionById, updateSessionStatus } from "@/core/booking/queries";
import { runTransitionEffects } from "@/core/booking/transition-effects";
import { enqueueSessionSync } from "@/modules/calendar/sync-queries";
import { drainCalendar } from "@/modules/calendar/drain";
import { db } from "@/lib/db";
import { isRequestExpired } from "@/lib/session-outcomes";

type Params = Promise<{ id: string }>;

// GET /api/sessions/[id]/action?token=...&action=confirm|cancel
// One-click email action — no login required, validates signed token
export async function GET(
  request: NextRequest,
  { params }: { params: Params }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");

  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const payload = verifyEmailAction(token);
  if (!payload || payload.sessionId !== id) {
    return new NextResponse("Invalid or expired link. Please log in to manage this session.", {
      status: 400,
      headers: { "Content-Type": "text/plain" },
    });
  }

  const session = await getSessionById(id);
  if (!session) {
    return new NextResponse("Session not found.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }

  // Idempotent: if already in target state, just redirect
  const targetStatus = payload.action === "confirm" ? "confirmed" : "cancelled";
  if (session.status === targetStatus) {
    const baseUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    return NextResponse.redirect(`${baseUrl}/session/${id}`);
  }

  // Validate transition
  const validTransitions: Record<string, string[]> = {
    requested: ["confirmed", "cancelled"],
    confirmed: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
    expired: [], // set only by the expiry job (#230)
  };

  if (!validTransitions[session.status]?.includes(targetStatus)) {
    return new NextResponse(
      `This session is already "${session.status}" and cannot be ${targetStatus}.`,
      { status: 400, headers: { "Content-Type": "text/plain" } }
    );
  }

  // A request whose start time has passed, or that's 7 days old, has expired
  // even if the daily expiry job hasn't run yet (#230)
  if (targetStatus === "confirmed" && isRequestExpired(session, new Date())) {
    return new NextResponse(
      "This request has expired, so it can't be confirmed. Log in to Grsshppr to see where it stands.",
      { status: 409, headers: { "Content-Type": "text/plain" } }
    );
  }

  // Status change and calendar sync queue commit together (RFC-0012 §5)
  const updated = await db.transaction(async (tx) => {
    const row = await updateSessionStatus(id, { from: session.status, to: targetStatus }, undefined, tx);
    if (row) await enqueueSessionSync(tx, session);
    return row;
  });
  // Someone else changed it since we read it (the expiry job, the in-app
  // buttons): nothing was written, so no emails, notifications or sync (#230)
  if (!updated) {
    return new NextResponse(
      "This request has already changed. Log in to Grsshppr to see where it stands.",
      { status: 409, headers: { "Content-Type": "text/plain" } }
    );
  }
  // Same emails and notifications as the in-app buttons (#140). These links
  // are only sent to the mentor, so the mentor is the one acting.
  // Calendar first, so the confirmation email can carry the Meet link (RFC-0012 §7).
  after(async () => {
    try {
      await drainCalendar({ sessionId: id }); // time-boxed; never throws
    } finally {
      await runTransitionEffects({ session, to: targetStatus, actorId: session.mentorId });
    }
  });

  const baseUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return NextResponse.redirect(`${baseUrl}/session/${id}`);
}
