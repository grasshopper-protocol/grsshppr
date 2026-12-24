import { and, eq, lte, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, sessions, users } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email";
import { RequestExpiredEmail } from "@/lib/emails/request-expired";
import { isDeletedUser } from "@/lib/account-deletion";
import { formatEmailDateTime } from "@/lib/email-time";
import { getUserTimeZone } from "@/core/profiles/queries";
import {
  REQUEST_EXPIRED_TYPE,
  REQUEST_EXPIRY_MS,
  requestExpiresAt,
  shouldNotifyExpiry,
} from "@/lib/session-outcomes";

/** Delay between emails, to stay under the email provider's rate limit. */
const EMAIL_SPACING_MS = 600;

export interface RequestExpiryResult {
  expired: number; // requests moved to "expired"
  silent: number; // of those, due too long ago to tell anyone (shouldNotifyExpiry)
  emailed: number; // mentee emails accepted by the provider
  emailFailed: number; // mentee emails that didn't go out (in-app note still sent)
}

/**
 * Expire every request the mentor didn't answer in time: at its start time or
 * REQUEST_EXPIRY_MS after it was made, whichever comes first (#230, ADR-0025).
 * The same rule as isRequestExpired(), as SQL.
 *
 * Each request is expired by its own conditional update (status still
 * "requested"). A confirm racing it uses the same precondition
 * (updateSessionStatus's `from`), so Postgres lets exactly one of the two
 * through: if the confirm lands first, this update matches nothing and no one
 * is told it expired; if this lands first, the confirm gets a 409. Two runs at
 * once can't both notify either.
 *
 * Both people get an in-app note; the mentee also gets an email pointing to
 * other mentors — but only for requests that fell due in the last 48 hours
 * (shouldNotifyExpiry). Older ones, like the backlog on the first run, expire
 * silently. Nobody is notified about, or as, a deleted account (ADR-0016).
 */
export async function expireRequests(now = new Date()): Promise<RequestExpiryResult> {
  const result: RequestExpiryResult = { expired: 0, silent: 0, emailed: 0, emailFailed: 0 };
  const due = and(
    eq(sessions.status, "requested"),
    or(lte(sessions.startsAt, now), lte(sessions.createdAt, new Date(now.getTime() - REQUEST_EXPIRY_MS)))
  );
  const candidates = await db.select({ id: sessions.id }).from(sessions).where(due);
  const baseUrl = process.env.BETTER_AUTH_URL ?? "https://www.grsshppr.org";

  let emailsAttempted = 0;
  for (const { id } of candidates) {
    const expired = await db.transaction(async (tx) => {
      const [s] = await tx
        .update(sessions)
        .set({ status: "expired" })
        .where(and(eq(sessions.id, id), due))
        .returning({
          mentorId: sessions.mentorId,
          menteeId: sessions.menteeId,
          startsAt: sessions.startsAt,
          createdAt: sessions.createdAt,
        });
      if (!s) return null; // confirmed, cancelled or expired concurrently

      // The mentor's "confirm or decline" prompt no longer applies.
      await tx
        .update(notifications)
        .set({ read: true })
        .where(and(eq(notifications.resourceId, id), eq(notifications.type, "action_required:confirm")));

      if (!shouldNotifyExpiry(s, now)) return { notify: null, silent: true };
      if (isDeletedUser(s.mentorId) || isDeletedUser(s.menteeId)) return { notify: null };
      const people = await tx
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(or(eq(users.id, s.mentorId), eq(users.id, s.menteeId)));
      const mentor = people.find((p) => p.id === s.mentorId);
      const mentee = people.find((p) => p.id === s.menteeId);
      if (!mentor || !mentee) return { notify: null };

      await tx.insert(notifications).values([
        {
          id: crypto.randomUUID(),
          userId: mentee.id,
          type: REQUEST_EXPIRED_TYPE,
          message: `Your request to ${mentor.name} expired before they responded`,
          resourceId: id,
        },
        {
          id: crypto.randomUUID(),
          userId: mentor.id,
          type: REQUEST_EXPIRED_TYPE,
          message: `A session request from ${mentee.name} expired without a response`,
          resourceId: id,
        },
      ]);
      return { notify: { mentee, mentorName: mentor.name, startsAt: s.startsAt, expiresAt: requestExpiresAt(s) } };
    });
    if (!expired) continue;
    result.expired++;
    if ("silent" in expired) result.silent++;
    if (!expired.notify) continue;

    const { mentee, mentorName, startsAt, expiresAt } = expired.notify;
    const timeZone = await getUserTimeZone(mentee.id);
    if (emailsAttempted++ > 0) await new Promise((r) => setTimeout(r, EMAIL_SPACING_MS));
    const sent = await sendEmail({
      to: mentee.email,
      subject: `Your request to ${mentorName} for ${formatEmailDateTime(startsAt.toISOString(), timeZone)} expired`,
      react: RequestExpiredEmail({
        recipientName: mentee.name,
        mentorName,
        expiresAt: expiresAt.toISOString(),
        timeZone,
        exploreUrl: `${baseUrl}/explore`,
      }),
      idempotencyKey: `request-expired:${id}`,
    });
    if (sent.ok) {
      result.emailed++;
    } else {
      // The request has already expired and the in-app note is in place, so
      // there's nothing to retry against: count it so the run shows red.
      result.emailFailed++;
      console.error(`[request-expiry] email failed (${sent.failure}) for session ${id}`);
    }
  }
  return result;
}
