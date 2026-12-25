# ADR-0027: Report, block and hide

- **Status:** Accepted
- **Date:** 2026-12-25
- **Discipline:** Product
- **Source RFC:** [RFC-0018](../product/rfc/RFC-0018-report-block-hide.md)

## Context

- Strangers meet 1:1 on video, and there was no way to report someone, block
  them or take a profile down short of editing the database (#231).
- The Terms already promise to "suspend or remove accounts or content that
  break these terms or put others at risk". There was no tool to do it.
- One operator runs the service and already has database access.

## Options

1. **A report link that only opens an email:** no build, but no record, no
   link to the session and no rate limit.
2. **Report, block and hide in the app, with an admin page:** easiest to
   operate, but it adds an admin role and a page to secure, for one person.
3. **Report, block and hide in the app, with hiding done by a script:** a
   stored record and safety tools for users, with no new permission level in
   the app.

## Decision

Option 3, as RFC-0018 describes:

- **Report** from a profile or a shared session. It's stored in `reports`, the
  operator gets an email at `OPERATOR_EMAIL` (a dedicated safety inbox in
  production), and the reported person isn't told. Limit: 5 per reporter per
  24 hours.
- **Block,** in both directions and silent. Neither person can book the other
  or see the other's profile, and open requests and upcoming sessions between
  them are cancelled without a reason. History stays.
- **Hide,** operator only, with `pnpm ops:hide`. It sets `profiles.hidden_at`
  and covers mentors and mentees: a hidden mentor can't be booked or found,
  and a hidden mentee can't book. Upcoming sessions are kept unless
  `--cancel-upcoming` is passed.
- **Reports are kept** for 12 months after they're resolved, even if either
  person deletes their account. Blocks go when either person deletes their
  account.

## Consequences

- **Easier:** users can protect themselves, and every enforcement action
  leaves a record.
- **Harder:** reports wait whenever the one operator is away. The report
  confirmation points people in danger to emergency services.
- **Committed to:**
  - two new tables and one new column, shipped in their own migration PR
    before the code;
  - the Privacy Policy and Terms wording in RFC-0018 §6, shipped with the code;
  - a daily job that deletes reports 12 months after they're resolved.
- **Follow-ups:**
  - the lawyer confirms the 12-month retention in the planned policy review;
  - set up the safety inbox and `OPERATOR_EMAIL` in production before launch;
  - revisit an admin page when there's a second operator or more than about
    10 reports a month.

## Links

- RFC: [RFC-0018](../product/rfc/RFC-0018-report-block-hide.md)
- Issue: [#231](https://github.com/grasshopper-protocol/grsshppr/issues/231)
- RFC PR: [#251](https://github.com/grasshopper-protocol/grsshppr/pull/251)
- Implementation PRs: to follow
