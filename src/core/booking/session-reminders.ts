import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { goals, notifications, sessionGoals, sessions, users } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email";
import { SessionReminderEmail } from "@/lib/emails/session-emails";
import { isDeletedUser } from "@/lib/account-deletion";
import { PROMPT_EMAIL_SPACING_MS } from "@/lib/feedback-prompts";
import { SESSION_REMINDER_TYPE, reminderKey, reminderSubject, reminderWindow } from "@/lib/session-reminders";
import { getUserTimeZone } from "@/core/profiles/queries";
import { lockPrompt } from "@/core/booking/feedback-prompts";

export interface SessionReminderResult {
  reminded: number; // in-app reminders created and kept
  emailed: number; // emails accepted by the provider
  lost: number; // transient email failure, twice in this run: claim undone, no reminder (see below)
  emailLost: number; // permanent email failures: in-app reminder kept, no email
  deferred: number; // not attempted (run budget reached); see below
}

/** Stop claiming new reminders after this long; the feedback prompts run next in the same cron. */
export const REMINDER_RUN_BUDGET_MS = 12_000;

/**
 * Sends the day-before reminder — an in-app note plus one email — to both
 * people in every confirmed session starting 12–38 hours from `now` (#211).
 *
 * Each (session, participant) pair is claimed under a transaction-scoped
 * advisory lock: re-check the session, then record the reminder as a
 * notification. Only the run that records it sends the email, with the pair as
 * the provider's idempotency key, so repeated or concurrent runs send nothing
 * twice. Same pattern as the feedback prompts (ADR-0017).
 *
 * Failures, honestly: a transient email failure is retried once in this run,
 * after the usual spacing. If that fails too, the claim is undone and the pair
 * counts as `lost`. It is not reliably retried: the next daily run only sees
 * it if the session also falls into that run's window (the 2-hour overlap of
 * reminderWindow), and the same holds for `deferred` pairs. A permanent email
 * failure keeps the in-app note (`emailLost`). Any of these fails the cron run
 * visibly (see /api/feedback/nudge).
 */
export async function issueSessionReminders(now: Date = new Date()): Promise<SessionReminderResult> {
  const result: SessionReminderResult = { reminded: 0, emailed: 0, lost: 0, emailLost: 0, deferred: 0 };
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

    const timeZone = await getUserTimeZone(userId);
    const send = async () => {
      if (emailsAttempted++ > 0) await new Promise((r) => setTimeout(r, PROMPT_EMAIL_SPACING_MS));
      return sendEmail({
        to: user.email,
        subject: reminderSubject(claim.partnerName, session.startsAt, timeZone),
        react: SessionReminderEmail({
          role: userId === session.mentorId ? "mentor" : "mentee",
          recipientName: user.name,
          partnerName: claim.partnerName,
          startsAt: session.startsAt.toISOString(),
          timeZone,
          sessionUrl: `${baseUrl}/session/${session.id}`,
          profileUrl: `${baseUrl}/profile`,
          videoUrl: claim.videoUrl,
          goals: goalsBySession.get(session.id) ?? [],
        }),
        idempotencyKey: key,
      });
    };

    let sent = await send();
    // One retry in this run for a transient failure; the same idempotency key
    // means the provider never delivers it twice.
    if (!sent.ok && sent.failure !== "permanent") sent = await send();

    if (sent.ok) {
      result.emailed++;
    } else if (sent.failure === "permanent") {
      result.emailLost++;
      console.error(`[session-reminders] email permanently failed for user ${userId}, session ${session.id}`);
    } else {
      // Failed twice. Undo the claim so the in-app note and the email stay
      // together; a later run can only pick it up inside the window overlap.
      await db.delete(notifications).where(eq(notifications.id, claim.notificationId));
      result.reminded--;
      result.lost++;
      console.error(`[session-reminders] email failed twice for user ${userId}, session ${session.id}; reminder lost`);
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
