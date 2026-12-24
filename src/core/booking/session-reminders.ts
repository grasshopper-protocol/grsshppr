import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { goals, notifications, sessionGoals, sessions, users } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email";
import { SessionReminderEmail } from "@/lib/emails/session-emails";
import { isDeletedUser } from "@/lib/account-deletion";
import { PROMPT_EMAIL_SPACING_MS } from "@/lib/feedback-prompts";
import { SESSION_REMINDER_TYPE, reminderKey, reminderWindow } from "@/lib/session-reminders";
import { getUserTimeZone } from "@/core/profiles/queries";
import { lockPrompt } from "@/core/booking/feedback-prompts";

export interface SessionReminderResult {
  reminded: number; // in-app reminders created and kept
  emailed: number; // emails accepted by the provider
  retrying: number; // transient email failures: claim undone, retried by a later run
  emailLost: number; // permanent email failures: in-app reminder kept, no email
  deferred: number; // not attempted (run budget reached)
}

/** Stop claiming new reminders after this long; the feedback prompts run next in the same cron. */
export const REMINDER_RUN_BUDGET_MS = 12_000;

/**
 * Sends the day-before reminder — an in-app note plus one email — to both
 * people in every confirmed session starting 12–36 hours from `now` (#211).
 *
 * Each (session, participant) pair is claimed under a transaction-scoped
 * advisory lock: re-check the session, then record the reminder as a
 * notification. Only the run that records it sends the email, with the pair as
 * the provider's idempotency key, so repeated or concurrent runs send nothing
 * twice. A transient email failure undoes the claim; a permanent one keeps the
 * in-app note. Same pattern as the feedback prompts (ADR-0017).
 */
export async function issueSessionReminders(now: Date = new Date()): Promise<SessionReminderResult> {
  const result: SessionReminderResult = { reminded: 0, emailed: 0, retrying: 0, emailLost: 0, deferred: 0 };
  const startedAt = Date.now();
  const { from, to } = reminderWindow(now);

  const due = await db
    .select({
      id: sessions.id,
      mentorId: sessions.mentorId,
      menteeId: sessions.menteeId,
      startsAt: sessions.startsAt,
    })
    .from(sessions)
    .where(and(eq(sessions.status, "confirmed"), gte(sessions.startsAt, from), lt(sessions.startsAt, to)));
  if (due.length === 0) return result;

  const ids = due.map((s) => s.id);
  const reminded = await db
    .select({ sessionId: notifications.resourceId, userId: notifications.userId })
    .from(notifications)
    .where(and(eq(notifications.type, SESSION_REMINDER_TYPE), inArray(notifications.resourceId, ids)));
  const handled = new Set(reminded.map((r) => reminderKey(r.sessionId ?? "", r.userId)));

  const plan = due.flatMap((s) =>
    isDeletedUser(s.mentorId) || isDeletedUser(s.menteeId)
      ? []
      : [
          { session: s, userId: s.mentorId, partnerId: s.menteeId },
          { session: s, userId: s.menteeId, partnerId: s.mentorId },
        ].filter((p) => !handled.has(reminderKey(s.id, p.userId)))
  );
  if (plan.length === 0) return result;

  const goalRows = await db
    .select({ sessionId: sessionGoals.sessionId, title: goals.title })
    .from(sessionGoals)
    .innerJoin(goals, eq(sessionGoals.goalId, goals.id))
    .where(inArray(sessionGoals.sessionId, ids));
  const goalsBySession = new Map<string, string[]>();
  for (const g of goalRows) goalsBySession.set(g.sessionId, [...(goalsBySession.get(g.sessionId) ?? []), g.title]);

  const people = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(inArray(users.id, [...new Set(plan.map((p) => p.userId))]));
  const byId = new Map(people.map((p) => [p.id, p]));
  const baseUrl = process.env.BETTER_AUTH_URL ?? "https://www.grsshppr.org";

  let emailsAttempted = 0;
  for (const [i, { session, userId, partnerId }] of plan.entries()) {
    if (Date.now() - startedAt > REMINDER_RUN_BUDGET_MS) {
      result.deferred = plan.length - i;
      break;
    }
    const user = byId.get(userId);
    if (!user) continue;
    const key = reminderKey(session.id, userId);

    const claim = await claimReminder(session.id, userId, partnerId, key);
    if (!claim) continue;
    result.reminded++;

    if (emailsAttempted++ > 0) await new Promise((r) => setTimeout(r, PROMPT_EMAIL_SPACING_MS));
    const sent = await sendEmail({
      to: user.email,
      subject: `Coming up: your session with ${claim.partnerName}`,
      react: SessionReminderEmail({
        recipientName: user.name,
        partnerName: claim.partnerName,
        startsAt: session.startsAt.toISOString(),
        timeZone: await getUserTimeZone(userId),
        sessionUrl: `${baseUrl}/session/${session.id}`,
        videoUrl: claim.videoUrl,
        goals: goalsBySession.get(session.id) ?? [],
      }),
      idempotencyKey: key,
    });

    if (sent.ok) {
      result.emailed++;
    } else if (sent.failure === "permanent") {
      result.emailLost++;
      console.error(`[session-reminders] email permanently failed for user ${userId}, session ${session.id}`);
    } else {
      // Undo the claim so a later run in the window can retry both together.
      await db.delete(notifications).where(eq(notifications.id, claim.notificationId));
      result.reminded--;
      result.retrying++;
    }
  }
  return result;
}

/**
 * Lock the pair, re-check what may have changed since planning (cancelled,
 * partner deleted, reminded by a concurrent run), and record the reminder.
 */
async function claimReminder(sessionId: string, userId: string, partnerId: string, key: string) {
  return db.transaction(async (tx) => {
    await lockPrompt(tx, key);

    const [s] = await tx
      .select({ status: sessions.status, mentorId: sessions.mentorId, menteeId: sessions.menteeId, videoUrl: sessions.videoUrl })
      .from(sessions)
      .where(eq(sessions.id, sessionId));
    if (!s || s.status !== "confirmed" || isDeletedUser(s.mentorId) || isDeletedUser(s.menteeId)) return null;

    const [done] = await tx
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.type, SESSION_REMINDER_TYPE),
          eq(notifications.resourceId, sessionId)
        )
      )
      .limit(1);
    if (done) return null;

    const [partner] = await tx.select({ name: users.name }).from(users).where(eq(users.id, partnerId));
    const partnerName = partner?.name ?? "your session partner";

    const id = crypto.randomUUID();
    await tx.insert(notifications).values({
      id,
      userId,
      type: SESSION_REMINDER_TYPE,
      message: `Coming up: your session with ${partnerName}`,
      resourceId: sessionId,
      priority: "info",
    });
    return { notificationId: id, partnerName, videoUrl: s.videoUrl };
  });
}
