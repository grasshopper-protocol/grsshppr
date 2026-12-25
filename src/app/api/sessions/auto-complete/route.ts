import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { eq, and, lt } from "drizzle-orm";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { expireRequests } from "@/core/booking/request-expiry";
import { deleteExpiredReports } from "@/core/safety/queries";

// The expiry step sends emails with spacing; stay well inside the limit.
export const maxDuration = 60;

// ponytail: Vercel cron (vercel.json) invokes GET daily; POST kept for manual runs.
// 1. Auto-completes confirmed sessions whose endsAt is >24h in the past. This
//    means "the time has passed", not "it happened": whether it happened is
//    each participant's answer (#230, ADR-0025).
// 2. Expires requests the mentor didn't answer in time (#230).
// 3. Deletes reports resolved more than 12 months ago (#231, RFC-0018 §5).
async function autoComplete(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const updated = await db
    .update(sessions)
    .set({ status: "completed" })
    .where(and(eq(sessions.status, "confirmed"), lt(sessions.endsAt, cutoff)))
    .returning({ id: sessions.id });

  const expiry = await expireRequests();
  // One counts-only line per run (no personal data), searchable with `vercel logs`.
  console.info(`[request-expiry] ${JSON.stringify(expiry)}`);
  const reportsDeleted = await deleteExpiredReports();

  // Fail the run visibly when an email didn't go out — Vercel's cron view only shows status.
  const status = expiry.emailFailed > 0 ? 500 : 200;
  return NextResponse.json({ completed: updated.length, ...expiry, reportsDeleted }, { status });
}

export { autoComplete as GET, autoComplete as POST };
