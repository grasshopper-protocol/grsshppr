/**
 * Report, block and hide: the rules that don't need a database (#231,
 * RFC-0018, ADR-0027). The queries live in src/core/safety/queries.ts.
 */

/** What the report form offers, in display order (RFC-0018 §1). */
export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or threats" },
  { value: "inappropriate", label: "Inappropriate or sexual content" },
  { value: "spam", label: "Selling, recruiting or spam" },
  { value: "impersonation", label: "Pretending to be someone else" },
  { value: "unsafe", label: "I felt unsafe" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_REASON_VALUES = REPORT_REASONS.map((r) => r.value) as [ReportReason, ...ReportReason[]];

export function reportReasonLabel(reason: ReportReason): string {
  return REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason;
}

export const REPORT_DETAILS_MAX = 2000;

/** At most this many reports per reporter in any 24 hours (RFC-0018 §1). */
export const REPORT_LIMIT = 5;
export const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A resolved report is deleted this long after it was resolved (RFC-0018 §5). */
export const REPORT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

export function reportWindowStart(now: Date): Date {
  return new Date(now.getTime() - REPORT_WINDOW_MS);
}

export function reportRetentionCutoff(now: Date): Date {
  return new Date(now.getTime() - REPORT_RETENTION_MS);
}

/** Whether one more report would go over the limit, given those in the window. */
export function isOverReportLimit(reportsInWindow: number): boolean {
  return reportsInWindow >= REPORT_LIMIT;
}

/** Shown to a paused mentee who tries to book (RFC-0018 §3). */
export const PAUSED_BOOKING_ERROR = "Your account can't book sessions right now. We've emailed you.";

/** Where report emails go: the safety inbox, else the legal contact (RFC-0018 §1). */
export function operatorEmail(env: { OPERATOR_EMAIL?: string }, fallback: string): string {
  return env.OPERATOR_EMAIL?.trim() || fallback;
}

export type OpsCommand = {
  action: "hide" | "unhide";
  slug: string;
  cancelUpcoming: boolean;
  note?: string;
  reportId?: string;
};

/**
 * Parses `ops-hide.ts <hide|unhide> <slug> [--cancel-upcoming] [--note "…"]
 * [--report <id>]`. Throws with a usage message on anything else, so a typo
 * never hides the wrong person.
 */
export function parseOpsArgs(argv: string[]): OpsCommand {
  const usage = 'Usage: ops-hide.ts <hide|unhide> <profile-slug> [--cancel-upcoming] [--note "<why>"] [--report <id>]';
  const [action, slug, ...rest] = argv;
  if ((action !== "hide" && action !== "unhide") || !slug || slug.startsWith("--")) throw new Error(usage);

  const cmd: OpsCommand = { action, slug, cancelUpcoming: false };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--cancel-upcoming") cmd.cancelUpcoming = true;
    else if (flag === "--note" || flag === "--report") {
      const value = rest[++i];
      if (!value || value.startsWith("--")) throw new Error(`${flag} needs a value. ${usage}`);
      if (flag === "--note") cmd.note = value;
      else cmd.reportId = value;
    } else throw new Error(`Unknown option ${flag}. ${usage}`);
  }
  if (action === "unhide" && cmd.cancelUpcoming) throw new Error(`--cancel-upcoming only applies to hide. ${usage}`);
  return cmd;
}
