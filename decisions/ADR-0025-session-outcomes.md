# ADR-0025: Record whether sessions happened, and expire unanswered requests

- **Status:** Proposed
- **Date:** 2026-12-24
- **Discipline:** Product
- **Source RFC:** none — light track ([RFC-0013](../product/rfc/RFC-0013-light-track-schema-changes.md), [ADR-0019](ADR-0019-light-track-schema-changes.md)) with the design note on issue [#230](https://github.com/grasshopper-protocol/grsshppr/issues/230) ([RFC-0016](../product/rfc/RFC-0016-lighter-process.md))

## Context

- The daily `auto-complete` job marks every confirmed session `completed` 24h
  after it ends, including no-shows.
- The mentor profile's public "N sessions completed" and the dashboard stats
  count those sessions, so the number overstates what happened.
- The roadmap target (mentors averaging 5+ held sessions) needs a "held"
  signal, and nothing records one.
- A request the mentor never answers stays `requested` forever, and the mentee
  is never told.

## Options

1. **Treat a rating as "held".** No schema change, but a no-show is never rated,
   so "didn't happen" looks the same as "didn't rate".
2. **A `missed` session status.** One answer overwrites the session for both
   people, and two conflicting answers can't be stored.
3. **A per-person answer table, plus an `expired` status (chosen).**
4. **Expire into `cancelled` with a reason.** That mixes "the mentor said no"
   with "the mentor never answered", which is the response-rate signal we want.

## Decision

**Schema** (migration `0005`, additive):
- `session_status` gains `expired`.
- New table `session_outcomes (id, session_id, user_id, held boolean, created_at)`:
  - unique on `(session_id, user_id)`;
  - both foreign keys cascade on delete, like `session_feedback`.

**Held rule:** a completed session counts as **held** when someone answered
Yes or rated it, and nobody answered No.
- A single No wins.
- No answer at all is **unknown**, and is not counted.
- The same rule exists in `heldState()` (`src/lib/session-outcomes.ts`) and as
  SQL in `isHeldSession()` (`src/core/booking/queries.ts`).
- This rule drives private metrics only: the baseline. Every count a person
  can see uses their own answers (see Counts).

**Asking:**
- "Did it happen?" is the first step of the existing feedback prompt, on the
  same terms as feedback (ADR-0018).
- Yes leads on to the rating. No ends the prompt, and that person can't rate
  the session.

**Expiry:**
- A `requested` session expires at its start time, or 7 days after it was
  made, whichever comes first.
- Only requests that expired in the last 48 hours notify anyone. Older ones,
  including the backlog on the first run, expire silently.
- A status change only applies if the session is still in the status it was
  read in, so a confirm and the expiry can't both win. A request past its
  start time can't be confirmed, even before the daily run expires it.
- It's done by a step in the daily `auto-complete` cron, so no new cron is
  needed.
- The mentee gets an in-app note and an email pointing to `/explore`. The
  mentor gets an in-app note, and their confirm prompt is resolved.
- Nobody is notified about, or as, a deleted account.
- `expired` is terminal.

**Counts:**
- The public mentor profile ("N sessions held") counts a completed session
  when the **mentor** answered Yes or rated it, and the mentor didn't answer
  No (`publicHeld()`). The mentee's answer never changes it.
- Each person's dashboard counts sessions by **their own** answers: the
  mentor's by `publicHeld()`, the mentee's by the same rule for the mentee.
  So nobody can work out their partner's answer from a count they see.
- The "last session" label skips only sessions the mentee said didn't happen.

**Baseline:** `pnpm metrics:baseline` prints aggregate counts only. When fewer
than 3 mentors are involved, it suppresses the counts that could identify one
(not held, expired, answer rate, per-mentor average).

**Privacy:**
- Each person's answer is stored per person and is never displayed to anyone.
  It's session state, like a cancellation, not a new kind of personal data.
- The public held count is derived per mentor, so it is built from the
  mentor's own answer only. Had it used the mentee's answer, a mentor with few
  mentees could work out what a mentee said from whether their count moved.
  The mentee prompt says their answer doesn't change the mentor's profile.
- The trade-off: the public count is **self-reported** by the mentor. Revisit
  this if the count is shown off the platform (the share card), where gaming
  matters more.
- Showing a "missed" count publicly would need an RFC (RFC-0016 §2.1).

## Reversal

- Drop `session_outcomes`, and map `expired` rows back to `cancelled` before
  removing the enum value.
- Data written before the change is untouched by either step.

## Consequences

- **Public counts drop.** Sessions nobody answered for no longer count. A
  smaller true number is the trade we chose.
- **The first run expires the backlog silently.** Mentees with old unanswered
  requests aren't emailed about them all at once.
- **A failed expiry email isn't retried,** because the request has already
  expired and the in-app note is in place. The cron run fails visibly instead.
- **Rollout takes two PRs.** Migrations reach production on merge, separately
  from the Vercel deploy (RFC-0013 rule 2), so the schema ships first and the
  code that uses it follows, as with ADR-0022.
- **The 5+ target is still open:** per mentor or per pair. The baseline reports
  both.

## Links

- Issue: [#230](https://github.com/grasshopper-protocol/grsshppr/issues/230)
- Related: [ADR-0017](ADR-0017-feedback-prompt-once.md) (feedback prompt),
  [ADR-0018](ADR-0018-one-feedback-window.md) (feedback window),
  [ADR-0016](ADR-0016-account-deletion-keeps-partner-history.md) (deleted accounts)
