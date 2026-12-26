# Changelog

All notable changes to Grasshopper are recorded here. Entries link back to the
[ADR](decisions) or [RFC](product/rfc) that decided them, so the *what* always
traces to the *why*.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Changes accumulate under **Unreleased** and become a dated version when a release
is cut.

## [Unreleased]

> Entries below cover 2026-10-25 and 2026-12-18 → 2026-12-26. Changes merged
> between 0.1.0 and 2026-10-24 (for example #117, #134, ADR-0012, ADR-0013),
> and the calendar work from 2026-10-26 to 2026-12-17, are not yet recorded
> here.

### Changed (2026-12-26): growth rings (#289)
- New visual language, "one ring per session held" (DESIGN.md → Growth rings):
  - homepage with animated growth rings around the unchanged logo, a ring mark
    on each promise, How it works steps that add a ring, and a seedline close (#291);
  - sign in and sign up beside resting rings (#292);
  - available mentors get a green avatar ring plus the word "Available",
    replacing a colour-only dot; Explore cards show sessions held or "New
    mentor"; the app nav marks the current page with `aria-current` (#293);
  - one ring per session held with each mentor (dashboard) and partner
    (session page), counted from the viewer's own answers only (#294);
  - empty states show a seed and one next step (#295);
  - foundations: ring geometry in `src/lib/growth-rings.ts` with tests,
    growth tokens, reduced-motion handling (#290).

### Changed (2026-12-26)
- Visual pass from the design audit, recorded in DESIGN.md:
  - one status scale: Badge gets `success`, `warning` and `info` variants on
    the status tokens, and every session, goal and history status uses them;
    cancelled reads neutral, not red (#280, closes #46);
  - content containers sit on a warm near-white card surface one step above
    the page; DESIGN.md's neutral ramp now matches the peach tokens (#282,
    closes #281);
  - the session page uses two columns, with details and actions in a sticky
    side panel and one primary action per state (#284, closes #283);
  - two in-app heading levels; the mentee dashboard drops its "Mentors"
    tile; the mentor booking panel gets a roomier slot grid and no
    greyed-out button (#286, closes #285).
- Lint is a hard gate in CI and the pre-commit hook
  ([ADR-0028](decisions/ADR-0028-lint-hard-gate.md), #275, closes #274).
- The public footer shows contributors from GitHub: top avatars and the total,
  bots left out (#301).
- Explore lists active mentors first, then quiet, paused and incomplete ones,
  with a rotation inside each group that changes daily. Mentors with an
  incomplete profile see on their dashboard that they're listed last and what's
  missing ([ADR-0029](decisions/ADR-0029-explore-order.md), #31).

### Fixed (2026-12-26)
- The header logo fits the header; dashboard goal and request rows stack on
  mobile instead of overflowing (#277, closes #276).
- Reschedule and Cancel on the dashboard's request row ask before cancelling
  (#279, closes #278).

### Added (2026-12-18 → 2026-12-25)
- Report and block from a profile or a shared session, and an operator pause
  (`pnpm ops:hide`). Blocks are silent and two-way; reports go only to the
  operator and are deleted 12 months after they're resolved
  ([RFC-0018](product/rfc/RFC-0018-report-block-hide.md),
  [ADR-0027](decisions/ADR-0027-report-block-hide.md), #252, #253, closes #231).
- Mentors' own private video link, copied onto sessions they confirm, and a
  reminder email to both people 12–38 hours before a session
  ([ADR-0026](decisions/ADR-0026-mentor-video-link.md), #247, #248, closes #211).
- "Did it happen?" after each session; unanswered requests expire at the start
  time or after 7 days; `pnpm metrics:baseline` prints aggregate counts
  ([ADR-0025](decisions/ADR-0025-session-outcomes.md), #240, #241, closes #230).
- "Your sessions with {name}" on each session page: the pair's other sessions,
  newest first, with status, linked goals and a preview of the shared notes, for
  both people and on requests too. It shows only what both can already open; a
  held session's label uses the viewer's own answer (#256, closes #225).

### Changed (2026-12-18 → 2026-12-25)
- Profiles and dashboards count sessions *held*, from the mentor's own answers,
  not every confirmed session (#241).
- Reschedule asks before it cancels the session (#243, closes #209).
- Process: community-informed, founder-led, with three tracks by risk
  ([RFC-0016](product/rfc/RFC-0016-lighter-process.md),
  [ADR-0024](decisions/ADR-0024-lighter-process.md), #238, closes #232). CI runs
  on every PR, stacked ones included (#250).
- Privacy Policy and Terms updated for session answers, meeting links, reports,
  blocks and pausing ([RFC-0017](product/rfc/RFC-0017-privacy-policy-update-dec-2026.md),
  #249, #253).
- The homepage says calendar events carry the session's video link (Google Meet,
  or the mentor's own link), not always a Meet link (#265, closes #264).
- Database driver postgres 3 → 4 (#236); Next.js 16.5.3, better-auth, resend and
  9 more minor and patch updates (#239); CI actions updated (#234).

### Fixed (2026-12-18 → 2026-12-25)
- Bookings are checked against the mentor's hours on the server, and two people
  can't take the same slot (#242, closes #193).
- "Last session" no longer shows a future date (#244, closes #213).
- Two calendar syncs can't work on the same session at once (#245, closes #194).
- Lint runs again: TypeScript held at 6.0.x until `typescript-eslint` supports 7
  (#237, closes #202), and 13 of the 14 problems it then found are cleared with
  no behaviour change (#259, refs #258).
- Mentors no longer see "Availability" twice in the user menu (#263, closes #262).
- Accessibility: consistent focus rings on interactive elements, and the
  notification badge is hidden from screen readers in favour of the bell's
  accessible name (#257, closes #44, #79).

### Security (2026-12-18 → 2026-12-25)
- The app refuses to start without a `BETTER_AUTH_SECRET` of at least 32
  characters (#246, closes #190).

### Added
- Privacy Policy and Terms of Service pages, linked from the footer and the
  sign-in and sign-up forms (#151, closes #147).
- [RFC-0012](product/rfc/RFC-0012-calendar-integration.md) calendar integration
  and [ADR-0014](decisions/ADR-0014-calendar-connection-auth-boundary.md)
  accepted; implementation tracked in #142 (#144).

### Changed
- Session emails show the time in the recipient's time zone when it is known
  (mentors, from their availability), with a zone label; otherwise in UTC.
- Public mentor profiles show only the number of mentee goals achieved, never
  goal titles or mentee names ([ADR-0015](decisions/ADR-0015-private-mentee-goals.md),
  #150, closes #148).
- Deleting an account keeps the partner's shared sessions and notes under a
  "Deleted user" placeholder and cancels upcoming sessions with a notification
  ([ADR-0016](decisions/ADR-0016-account-deletion-keeps-partner-history.md),
  #153, closes #149).
- The daily feedback-nudge cron is paused until it can't send duplicates
  (#156, refs #154).

### Fixed
- Mentors credited on a mentee's goal can delete their account (#153).
- Cron routes accept Vercel Cron's `GET`, so scheduled runs execute (#155,
  closes #138).

### Security
- Next.js 16.4.0 → 16.4.2 for a critical RCE advisory (#146, closes #145).
- Cron routes fail closed when `CRON_SECRET` is unset and compare it in
  constant time (#155).
- Mentee names and goal titles are no longer published on public, indexed
  pages (#150).

## [0.1.0] - 2026-07-14

First tagged pre-release. Core mentoring platform (profiles, booking, notes,
goals) plus the open-product machinery and a security/quality baseline.

### Added
- Testing suite on Node's built-in runner with an enforced coverage gate
  (95% lines / 90% branches / 95% funcs) over `src/lib` pure logic
  ([RFC-0009](product/rfc/RFC-0009-testing-policy.md),
  [ADR-0011](decisions/ADR-0011-testing-gate.md)).
- Feedback & issue-handling workflow — GitHub Issues as the default channel,
  bug reports auto-escalated for triage, and enhancements tracked as issues
  first (promoted to an RFC when major).
- OpenSSF Scorecard publishing and the OpenSSF Best Practices (passing) badge.
- Status token layer — `success` / `warning` / `info` semantic tokens, with
  `success` on the brand `grass` ramp ([ADR-0006](decisions/ADR-0006-status-token-layer.md),
  [RFC-0003](product/rfc/RFC-0003-status-token-layer.md)).
- Interaction-state and motion tokens — hover / focus / active / disabled and
  transition primitives ([ADR-0007](decisions/ADR-0007-interaction-states-motion.md),
  [RFC-0004](product/rfc/RFC-0004-interaction-states-motion.md)).
- Brand color adoption — `grass` mapped onto `--ring` / `--accent`, links, and
  selected states (minimal mapping) ([ADR-0005](decisions/ADR-0005-brand-color-minimal-mapping.md),
  [RFC-0002](product/rfc/RFC-0002-brand-color-adoption.md)).
- Component inventory — [design/patterns/](design/patterns/README.md).
- Open-product scaffolding — public [roadmap](product/roadmap), [RFC](product/rfc)
  and [ADR](decisions) pipelines, [governance](governance/GOVERNANCE.md),
  [personas](product/personas.md), and contributor on-ramp (ladder, labels,
  `good first issue` / `help wanted`).
- DB Migrate CI workflow applying generated migrations to production
  ([ADR-0003](decisions/ADR-0003-schema-migrations.md)).

### Changed
- Schema changes now ship as generated migrations (`db:generate` + `db:migrate`)
  instead of `db:push` against production ([ADR-0003](decisions/ADR-0003-schema-migrations.md)).
- Incident notes moved out of agent memory into [postmortems/](postmortems).

### Removed
- `@vercel/analytics` and `@vercel/speed-insights` — they contradicted the
  no-telemetry policy.

### Security
- Supply-chain hardening baseline — least-privilege workflow permissions,
  SHA-pinned GitHub Actions and a digest-pinned Docker base image, Dependabot,
  CodeQL SAST, and patched transitive advisories (postcss, esbuild)
  ([ADR-0010](decisions/ADR-0010-supply-chain-hardening.md)).
- Rotated the leaked Neon database credential.

---

> **How to update:** add your change under **Unreleased** in the right category,
> and link the ADR/RFC that decided it. Trivial fixes (typos, copy) don't need an
> entry. When a release is cut, the Unreleased block becomes a dated version.
