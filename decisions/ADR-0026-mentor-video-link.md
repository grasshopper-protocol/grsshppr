# ADR-0026: A mentor's own video link, copied onto confirmed sessions

- **Status:** Proposed
- **Date:** 2026-12-24
- **Discipline:** Product
- **Source RFC:** none — light track ([RFC-0013](../product/rfc/RFC-0013-light-track-schema-changes.md), [ADR-0019](ADR-0019-light-track-schema-changes.md)) with the design note on issue [#211](https://github.com/grasshopper-protocol/grsshppr/issues/211) ([RFC-0016](../product/rfc/RFC-0016-lighter-process.md))

## Context

- A session only gets a video link when calendar sync creates a Google Meet
  (RFC-0012). Mentors without Google Calendar get no link at all.
- Mentors who meet on Zoom, Teams, Jitsi or Whereby get a Meet anyway once they
  connect Google Calendar, including on sessions already arranged elsewhere.
- The roadmap's "Every session has a place to meet" needs a link that doesn't
  depend on Google.

## Options

1. **A link typed in for each session at confirm time.** Flexible, but adds a
   step to every confirmation, and most mentors use one room.
2. **Reuse the profile's `links` array.** No schema change, but those links are
   public, and a meeting room mustn't be.
3. **A private `profiles.video_url`, copied onto sessions on confirm (chosen).**

## Decision

**Schema** (migration `0006`, additive): `profiles.video_url text NULL`.

**Rules:**
- An `https://` URL of at most 500 characters, set by the mentor on their
  profile. Only the mentee of a confirmed session ever sees it. It is never on
  the public profile or in any API that serves other people's profiles.
- On confirm, the mentor's link is copied into the session's existing
  `video_url` in the same transaction. Everything that shows `video_url` today
  (session page, confirmation email, `.ics`, calendar event) uses it unchanged.
- Calendar sync already skips creating a Meet when a session has a link, so a
  mentor with their own link never gets a Meet. Mentors without one keep Meet.
- Changing the link updates the mentor's upcoming confirmed sessions that have
  no link or carry their previous own link, and re-queues their calendar sync.
  A session with a Meet keeps it: a link someone was already sent never
  disappears. Clearing the link affects future confirmations only.

**Privacy:**
- It's not a new kind of personal data: it's a URL the mentor chooses to add,
  like their profile links. But it's handled differently. Profile links are
  public; this one is private, goes to a confirmed session's mentee by email
  and the session page, and into calendars. The link's service (Zoom, Teams…)
  is the mentor's choice, so its terms apply to the call.
- The Privacy Policy doesn't describe that yet (it lists profile links as
  public), so it needs a short update. That's its own RFC, since RFC-0016
  §2.1 requires one for any policy change. The code that uses this column
  ships after that update.
- On account deletion, the link is removed from the profile and from the
  departing mentor's sessions (it often carries a room password).

## Reversal

- Drop the column. Sessions keep the links already copied onto them, as they
  keep Meet links today.

## Consequences

- **Rollout takes two PRs:** the schema ships first, the code that uses it
  follows (RFC-0013 rule 2), as with ADR-0022 and ADR-0025.
- **The link is the mentor's choice of URL,** like their profile links. We check
  it's `https://`, not which service it points to.
- **Day-before reminders** ship in the same feature (#211) with no schema change:
  the notifications table is their once-only ledger, as for feedback prompts
  ([ADR-0017](ADR-0017-feedback-prompt-once.md)).
- **A reminder can be lost.** The daily run covers sessions 12–38 hours ahead
  and retries a failed email once; if that fails too, the reminder is counted
  as lost and the run fails visibly in Vercel's cron view.

## Links

- Issue: [#211](https://github.com/grasshopper-protocol/grsshppr/issues/211)
- Related: [RFC-0012](../product/rfc/RFC-0012-calendar-integration.md) (calendar
  sync and Meet), [ADR-0017](ADR-0017-feedback-prompt-once.md)
