# Now

Committed and in flight. Every item has an owner and an open issue.

**Positioning:** Grsshppr is for mentoring with a purpose: a goal, and sessions
that build on each other. It isn't for one-off calls.
**Six-month target (to June 2027):** active mentors average **5+ held sessions**.
"Held" means the session happened, not just that it was booked.

Set in the December 2026 roadmap review ([#228](https://github.com/grasshopper-protocol/grsshppr/issues/228)). Filter issues by the
[`horizon: now`](https://github.com/grasshopper-protocol/grsshppr/issues/?q=is%3Aopen+label%3A%22horizon%3A+now%22) label.

## Design the purposeful loop
- **Prototype the six steps: goal, match, meet, next session, progress, share.**
  Try it with the users we have, then write a short design note. Owner: natos ·
  [#229](https://github.com/grasshopper-protocol/grsshppr/issues/229). _Why now:_ goals and continuity are the positioning, and nothing yet
  shows what that experience looks like. The prototype shapes everything in
  **Next**.

## Every session has a place to meet
- **Mentors can use their own video link, and both people get a reminder email
  the day before.** Owner: natos · [#211](https://github.com/grasshopper-protocol/grsshppr/issues/211). _Why now:_ without Google Calendar
  there's no meeting link at all, and there are no reminders. The crons run once
  a day, so the reminder is a day-before email.

## Fix the loop bugs
- Overlapping and out-of-hours bookings [#193](https://github.com/grasshopper-protocol/grsshppr/issues/193), one-click "reschedule" that
  cancels [#209](https://github.com/grasshopper-protocol/grsshppr/issues/209), a negative "last session" date [#213](https://github.com/grasshopper-protocol/grsshppr/issues/213), starting without a
  proper auth secret [#190](https://github.com/grasshopper-protocol/grsshppr/issues/190), and two calendar drains working one row
  [#194](https://github.com/grasshopper-protocol/grsshppr/issues/194). Owner: natos. _Why now:_ each one breaks trust in the loop.
- **Lint runs again.** TypeScript is held at 6.0.x until `typescript-eslint`
  supports TypeScript 7 [#202](https://github.com/grasshopper-protocol/grsshppr/issues/202).

## Count what really happened
- **After a session, ask whether it happened. Expire requests nobody answered,
  and tell the mentee.** Take a first baseline from aggregate counts. Owner:
  natos · [#230](https://github.com/grasshopper-protocol/grsshppr/issues/230). _Why now:_ every confirmed session is counted as completed,
  no-shows included, so the six-month target can't be measured.

## Basic safety
- **Report and block on profiles and sessions, and an operator "hide
  profile".** Owner: natos · [#231](https://github.com/grasshopper-protocol/grsshppr/issues/231). _Why now:_ strangers meet 1:1 on video
  with no way to report anyone.

## Lighter process
- **Community-informed, founder-led.** Features need an issue and a short design
  note. RFCs only for personal data, destructive schema changes, security,
  dependencies and governance. Owner: natos · [#232](https://github.com/grasshopper-protocol/grsshppr/issues/232) (needs one governance
  RFC). _Why now:_ the ceremony costs more than it protects for a team this
  size.

## Finish calendar verification, then freeze
- Submit Google OAuth verification ([checklist](../google-oauth-verification.md)),
  then take on no new calendar features. Owner: natos · [#142](https://github.com/grasshopper-protocol/grsshppr/issues/142).

> Contributor-friendly work stays open as `good first issue` and isn't tracked
> here: design-token adoption ([#46](https://github.com/grasshopper-protocol/grsshppr/issues/46), [#47](https://github.com/grasshopper-protocol/grsshppr/issues/47), [#45](https://github.com/grasshopper-protocol/grsshppr/issues/45)), the accessibility pass
> ([#44](https://github.com/grasshopper-protocol/grsshppr/issues/44) + [#79](https://github.com/grasshopper-protocol/grsshppr/issues/79)), loading states ([#80](https://github.com/grasshopper-protocol/grsshppr/issues/80)) and the contributor quick start
> ([#77](https://github.com/grasshopper-protocol/grsshppr/issues/77)).
>
> Update this list as items ship. Move completed items into the decision log
> ([decisions/LOG.md](../../decisions/LOG.md)) or the release notes, not here.

## Recently shipped (moved out of Now)

**2026-10-25 → 2026-12-18. Unreleased; see the [CHANGELOG](../../CHANGELOG.md#unreleased).**

- Google Calendar sync ([RFC-0012](../rfc/RFC-0012-calendar-integration.md) Phases 0–1): a private `.ics` feed (#180), then connecting Google Calendar and pushing sessions with a video link (#188, #189, #191, #197, #207, #208, #212, #214). It's live behind an allow-list until Google verifies the app; see the [verification checklist](../google-oauth-verification.md).
- Session times in the recipient's time zone in emails (#224).
- Availability frees cancelled slots and blocks every slot a session overlaps (#183). Email-link confirm and decline send the same emails as the app (#184). One rating per person per session, enforced in the database (#178).
- Process: Postgres integration tests as a CI gate ([RFC-0014](../rfc/RFC-0014-postgres-integration-tests.md), #187), a light track for small schema changes ([RFC-0013](../rfc/RFC-0013-light-track-schema-changes.md)), and branch protection for everyone ([RFC-0015](../rfc/RFC-0015-branch-protection-for-everyone.md)).

**2026-10-25 — unreleased (see [CHANGELOG](../../CHANGELOG.md#unreleased)).**

- Post-session feedback: the prompt goes out once per person (#165, closes #154,
  [ADR-0017](../../decisions/ADR-0017-feedback-prompt-once.md)); every feedback
  link lands on a working form within one 7-day window (#169, re-land of #166,
  closes #157, [ADR-0018](../../decisions/ADR-0018-one-feedback-window.md));
  accessible rating form (#167, closes #158). The daily nudge is back on.
- Next.js 16.4.0 → 16.4.2 for a critical RCE advisory (#146, closes #145).
- Public mentor profiles show only an anonymous count of mentee goals
  achieved (#150, closes #148,
  [ADR-0015](../../decisions/ADR-0015-private-mentee-goals.md)).
- Privacy Policy and Terms of Service pages (#151, closes #147).
- Account deletion keeps partners' session history under a "Deleted user"
  placeholder, and mentors credited on goals can delete their account (#153,
  closes #149, [ADR-0016](../../decisions/ADR-0016-account-deletion-keeps-partner-history.md)).
- Cron routes accept Vercel's `GET` and fail closed without `CRON_SECRET`
  (#155, closes #138); the feedback nudge was paused (#156) until #165 made it safe.
- Calendar integration accepted: [RFC-0012](../rfc/RFC-0012-calendar-integration.md) /
  [ADR-0014](../../decisions/ADR-0014-calendar-connection-auth-boundary.md) (#144).

**[v0.1.0](../../CHANGELOG.md) — first tagged pre-release (Beta), 2026-07-14.**

- Cut the **v0.1.0** pre-release; status moved Alpha → Beta.
- Security baseline — least-privilege CI, SHA-pinned actions + a digest-pinned
  Docker base image, Dependabot, CodeQL SAST, and patched transitive advisories
  ([ADR-0010](../../decisions/ADR-0010-supply-chain-hardening.md)).
- Testing suite + enforced coverage gate (95 / 90 / 95) over `src/lib` pure
  logic ([RFC-0009](../rfc/RFC-0009-testing-policy.md),
  [ADR-0011](../../decisions/ADR-0011-testing-gate.md)).
- Feedback & issue-handling workflow — GitHub Issues as the default channel,
  bug reports auto-escalated for triage.
- OpenSSF Scorecard published + OpenSSF Best Practices (passing) badge.
- Email notifications on booking — confirm / cancel links via Resend.
- Session cancel flow.
- Rotated the leaked Neon credential.
- Removed `@vercel/analytics` + `@vercel/speed-insights` to honor the
  no-telemetry policy.
- Adopted generated migrations and a green DB Migrate CI workflow
  ([ADR-0003](../../decisions/ADR-0003-schema-migrations.md)).
- Published governance + open-product scaffolding (roadmap, RFCs, ADRs).
- Decided the design-system direction — minimal
  ([ADR-0005](../../decisions/ADR-0005-brand-color-minimal-mapping.md)) — and
  added status / interaction / motion token layers.
