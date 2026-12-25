import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, users } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email";
import { ReportEmail } from "@/lib/emails/report-email";
import { LEGAL_CONTACT_EMAIL } from "@/components/legal-page";
import { operatorEmail, reportReasonLabel, type ReportReason } from "@/lib/safety";

const BASE_URL = () => process.env.BETTER_AUTH_URL ?? "https://www.grsshppr.org";

/** Emails the operator about one report. Never throws (sendEmail doesn't). */
export async function notifyOperatorOfReport(report: {
  id: string;
  reporterId: string;
  reportedId: string;
  sessionId: string | null;
  reason: ReportReason;
  details?: string;
  createdAt: Date;
}) {
  const people = await db
    .select({ id: users.id, name: users.name, slug: profiles.slug, role: profiles.role })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(inArray(users.id, [report.reporterId, report.reportedId]));
  const find = (id: string) => people.find((p) => p.id === id);
  // Only mentors have a public page; for anyone else the name and slug are enough to act on.
  const url = (p?: (typeof people)[number]) =>
    p?.slug && p.role === "mentor" ? `${BASE_URL()}/mentor/${p.slug}` : null;
  const label = (p?: (typeof people)[number]) => (p ? `${p.name}${p.slug ? ` (${p.slug})` : ""}` : "Unknown");

  const reporter = find(report.reporterId);
  const reported = find(report.reportedId);
  const reasonLabel = reportReasonLabel(report.reason);

  return sendEmail({
    to: operatorEmail({ OPERATOR_EMAIL: process.env.OPERATOR_EMAIL }, LEGAL_CONTACT_EMAIL),
    subject: `Report: ${reasonLabel} — ${reported?.name ?? "a user"}`,
    idempotencyKey: `report:${report.id}`,
    react: ReportEmail({
      reportId: report.id,
      reasonLabel,
      details: report.details,
      reporterName: label(reporter),
      reporterUrl: url(reporter),
      reportedName: label(reported),
      reportedUrl: url(reported),
      sessionUrl: report.sessionId ? `${BASE_URL()}/session/${report.sessionId}` : null,
      createdAt: report.createdAt.toISOString(),
    }),
  });
}
