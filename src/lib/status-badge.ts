/**
 * One status, one colour, everywhere (#46). Maps the statuses the app shows
 * onto the Badge's semantic variants, which use the status tokens' tint
 * pairs (`-subtle` background, `-text` foreground; ADR-0006, ADR-0013).
 *
 * Waiting on someone is warning, coming up is info, done is success, and
 * anything that ended without happening is neutral: a cancelled or expired
 * session isn't an error, so it never reads as red.
 */
export type StatusVariant = "success" | "warning" | "info" | "secondary";

const SESSION: Record<string, StatusVariant> = {
  requested: "warning",
  confirmed: "info",
  completed: "success",
  cancelled: "secondary",
  expired: "secondary",
};

const GOAL: Record<string, StatusVariant> = {
  active: "info",
  paused: "warning",
  completed: "success",
};

export function sessionStatusVariant(status: string): StatusVariant {
  return SESSION[status] ?? "secondary";
}

export function goalStatusVariant(status: string): StatusVariant {
  return GOAL[status] ?? "secondary";
}

/**
 * For a pair-history label (see historyLabel): "held" is success; "didn't
 * happen" and a completed session the viewer never answered stay neutral,
 * since only the viewer's own answer counts as a result.
 */
export function historyLabelVariant(label: string): StatusVariant {
  if (label === "held") return "success";
  if (label === "completed" || label === "didn't happen") return "secondary";
  return sessionStatusVariant(label);
}
