# RFC-0018: Report, block and hide

- **Status:** Accepted
- **Author:** natos (drafted by an AI agent)
- **Created:** 2026-12-25
- **Discipline:** Product
- **Tracking issue:** #231

## Summary

Add three basic safety tools:

1. **Report:** anyone signed in can report a person from their profile or
   from a shared session. The report is stored and the operator gets an email.
2. **Block:** either person can block the other. After that, neither can book
   the other or see the other's profile, and requests between them are
   cancelled.
3. **Hide:** the operator can hide a person. A hidden mentor is taken off
   Explore and can't be booked; a hidden mentee can't book anyone.

The change needs two new tables (`reports`, `blocks`), one new profile column
(`hidden_at`), a Privacy Policy update and a small Terms update.

## Motivation

- Anyone can sign up as a mentor and meet strangers 1:1 on video. Today
  there's no way to report someone, block them or take a profile down, short of
  editing the database.
- The Terms already say "We may suspend or remove accounts or content that
  break these terms or put others at risk". We have no tool to do it.
- This has to exist before we recruit mentors in earnest (roadmap, Now).
- **Why an RFC:** under RFC-0016 §2.1, safety, new personal data (reports
  about people) and permissions (an operator action) each need one.

If we do nothing, the first serious incident is handled by hand in the
production database, with no record and no way for the person to stop it
happening again.

## Proposal

### 1. Report

**Where:** a "Report" link on every public profile, and in the menu on the
session page for both people in the session. You can't report yourself, or a
deleted user.

**The form** is a dialog with:

- **What happened?** Pick one: harassment or threats; inappropriate or sexual
  content; selling, recruiting or spam; pretending to be someone else; felt
  unsafe; something else.
- **Tell us more (optional):** free text, up to 2,000 characters.
- **Also block them** (checkbox, off by default).
- Button: **Send report**.

**After sending:** "Thanks. We read every report. If you're in danger now,
contact your local emergency services." The reporter gets no further status
updates in v1.

**What happens:**

- A row goes into `reports`.
- The operator gets one email with the reason, the details, both profile
  links and the session link if there is one. The email goes to
  `OPERATOR_EMAIL`, a new environment variable. In production it's a
  **dedicated safety inbox**, separate from the legal contact, so reports
  don't get buried and the inbox can be handed over on its own later. A
  self-hosted copy without it set falls back to the legal contact address.
- **The reported person is not told.** Telling them could put the reporter at
  risk.
- **Limit:** 5 reports per reporter per 24 hours, to stop the form being used
  to flood the inbox.

### 2. Block

**Where:** a "Block" item next to "Report" (profile and session page). It asks
first: "Block {name}? You won't see each other's profiles, and neither of you
can book the other. Requests between you are cancelled. They aren't told you
blocked them." Unblocking is in Settings → Blocked people.

**What it does**, in both directions:

- Neither can book the other: the booking API refuses with the same message
  as a mentor who isn't taking bookings, so the block isn't revealed.
- Each other's profile returns "not found", and neither appears in the
  other's Explore.
- Open **requests** between them are cancelled. **Upcoming confirmed sessions**
  are cancelled too, with the normal "session cancelled" notice and no reason
  given, so the block itself isn't revealed. Calendar sync removes the events.
- **Past sessions, notes and feedback stay** in both histories, as today.

A block is a pair `(blocker, blocked)`. Either person deleting their account
removes it.

### 3. Hide (operator only)

v1 has **no admin screen**. The operator hides or unhides a person, mentor
or mentee, with a script run against production:

```
pnpm ops:hide <profile-slug> [--cancel-upcoming] [--note "<why>"]
pnpm ops:unhide <profile-slug>
```

A hidden person:

- **as a mentor,** their profile returns "not found" to everyone but them, it
  isn't in Explore, and it can't be booked;
- **as a mentee,** they can't request a session with anyone. The booking API
  refuses with "Your account can't book sessions right now. We've emailed
  you.";
- keeps their upcoming sessions unless `--cancel-upcoming` is passed, so a
  mistaken or precautionary hide costs nothing. The operator cancels when a
  report is serious;
- sees a banner: "Your account is paused while we look into a report. We'll
  email you." The Terms already promise to say why "unless doing so would be
  unsafe or unlawful". The operator emails them by hand.

Every user has a profile row, mentees included, so one `hidden_at` column
covers both.

The script also marks the report it acted on (`--report <id>`) as actioned,
so we have a record.

Why a script and not a page: an admin page means a new permission level in the
app, which is a new attack surface for one person who already has database
access. We build the page only once there's a second operator, or more
reports than one person can handle by email.

### 4. Data model

```
reports
  id              text pk
  reporter_id     text → users.id   on delete set null
  reported_id     text → users.id   on delete set null
  session_id      text → sessions.id on delete set null, nullable
  reason          report_reason enum
  details         text, nullable, ≤ 2000
  status          report_status enum (open | actioned | dismissed), default open
  resolution_note text, nullable
  created_at      timestamptz
  resolved_at     timestamptz, nullable

blocks
  blocker_id  text → users.id on delete cascade
  blocked_id  text → users.id on delete cascade
  created_at  timestamptz
  primary key (blocker_id, blocked_id)

profiles.hidden_at  timestamptz, nullable
```

All three are additive. But because the change adds a new kind of personal
data and an operator action, it ships on the RFC track, not the light track.
The migration still goes in its own PR before the code, as with #240 and #247.

### 5. Keeping reports

- A report stays for **12 months after it's resolved**, then a daily job
  deletes it. Open reports stay until resolved.
- If the **reporter** deletes their account, the report stays, but
  `reporter_id` becomes null: it's still a safety record.
- If the **reported person** deletes their account, the report also stays for
  the same 12 months, with `reported_id` null. That keeps the history, but
  only someone who already has the notes can link it to a person.
- Reports are never shown in the app to anyone.

### 6. Privacy Policy and Terms

These ship in the same PR as the code, so the policy never describes something
that doesn't exist yet. The wording to add:

- **What we collect:** "If you report someone, we keep your report: who you
  reported, the reason you picked, anything you wrote and, if you made it from
  a session, which session. If you block someone, we keep that you blocked
  them."
- **Why we use it:** "We use reports to keep people safe and enforce our Terms.
  We use blocks only to keep you and the person you blocked apart."
- **What other people can see:** "The person you report or block is not told.
  Only the operator reads reports."
- **How long we keep it:** "We keep a report for 12 months after we've dealt
  with it, even if you or the person you reported delete your account. Blocks
  are deleted when either of you deletes your account."
- **Terms, Suspension:** add "We may pause your account, so your profile is
  hidden and you can't book or be booked, while we look into a report."

## Alternatives considered

- **Report by email only (a `mailto:` link):** no build, but no record, no
  link to the session and no rate limit. People also hesitate to email a named
  person. Rejected as too weak for strangers meeting on video.
- **An admin page now:** easier for a non-technical operator, but it adds an
  admin role, auth checks and a page to secure, all for one operator who
  already has database access. Deferred; revisit when there's a second
  operator or more than ~10 reports a month.
- **Telling the reported person, or showing "blocked":** more transparent, but
  it can escalate harassment and put the reporter at risk. Rejected.
- **Block = hide from Explore only:** simpler, but a blocked person could still
  book from a saved link. Rejected.
- **Automatic hide after N reports:** fast, but easy to abuse with a few
  accounts. Rejected for v1: a person decides.
- **Keep reports forever:** best history, but it holds data on people longer
  than we need. 12 months after resolution is the middle ground. See the open
  questions.

## Risks & trade-offs

- **One operator is a single point of failure.** If you're away, reports wait.
  The "if you're in danger" line points people to emergency services, but the
  app has no out-of-hours response. That's acceptable for an early product,
  and it should be said, not hidden.
- **Silent blocks cancel sessions.** The other person sees a cancellation with
  no reason and may rebook from the link. They can't, though: the booking is
  refused like any unavailable mentor.
- **Abuse of the report form** to harass someone through the operator is
  limited by the rate limit and by a person deciding.
- **Legal:** keeping reports after deletion is a retention choice. We ship
  with 12 months and ask the lawyer to confirm it, under Singapore's PDPA and
  GDPR for EU users, as part of the Privacy Policy review already planned. If
  they ask for less, it's one constant and one sentence in the policy.
- **Cost:** 2 tables, 1 column, 3 small API routes, 2 dialogs, a Settings list
  and a script. Roughly the size of #230.

## Decisions on the open questions

Settled with natos on 2026-12-25:

1. **Retention:** 12 months after a report is resolved, kept even if either
   person deletes their account. The lawyer confirms it in the planned policy
   review; it doesn't block shipping.
2. **Operator inbox:** a separate safety inbox, set as `OPERATOR_EMAIL` in
   production. It's not the legal contact.
3. **Upcoming sessions on hide:** kept by default. `--cancel-upcoming` cancels
   them.
4. **Mentees:** hide covers them too. A hidden mentee can't book anyone, using
   the same `hidden_at` column.

## Open questions

None left for acceptance.

## Outcome

Accepted by natos on 2026-12-25, with the four open questions settled as
above. Decision recorded in
[ADR-0027](../../decisions/ADR-0027-report-block-hide.md). Implementation
follows in two PRs: the schema (`reports`, `blocks`, `profiles.hidden_at`)
first, then the code with the Privacy Policy and Terms updates.
