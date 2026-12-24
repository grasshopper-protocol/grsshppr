import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { issueFeedbackPrompts } from "@/core/booking/feedback-prompts";
import { issueSessionReminders } from "@/core/booking/session-reminders";

// Reminders stop claiming at REMINDER_RUN_BUDGET_MS and the prompt loop at
// PROMPT_RUN_BUDGET_MS after its own start: together well inside this.
export const maxDuration = 60;

// ponytail: Vercel cron invokes GET daily (POST kept for manual runs). First
// reminds both people of every confirmed session starting 12–36h from now
// (#211); then prompts every participant of a recently completed session who
// hasn't been prompted or left feedback yet. Each is sent once, however often
// this runs (ADR-0017).
async function nudge(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Reminders first: they're time-sensitive, and a late prompt can still go tomorrow.
  const reminders = await issueSessionReminders();
  // One counts-only line per run (no personal data), searchable with `vercel logs`.
  console.info(`[session-reminders] ${JSON.stringify(reminders)}`);

  const result = await issueFeedbackPrompts();
  console.info(`[feedback-prompts] ${JSON.stringify(result)}`);

  // Fail the run visibly when any email didn't go out — Vercel's cron view only shows status.
  const failed =
    result.retrying + result.emailLost + reminders.retrying + reminders.emailLost + reminders.deferred > 0;
  return NextResponse.json({ nudgesSent: result.emailed, ...result, reminders }, { status: failed ? 500 : 200 });
}

export { nudge as GET, nudge as POST };
