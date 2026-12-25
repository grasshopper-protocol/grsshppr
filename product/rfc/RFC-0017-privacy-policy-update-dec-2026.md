# RFC-0017: Privacy Policy update for session outcomes, reminders and private video links

- **Status:** Accepted
- **Author:** natos (drafted by an AI agent)
- **Created:** 2026-12-24
- **Discipline:** Product
- **Tracking issues:** #230, #211

## Summary

Four changes waiting to ship collect or share data in ways the Privacy Policy
doesn't describe yet: "Did it happen?" answers (#230), expiry emails (#230),
day-before reminders (#211) and a mentor's private video link (#211). This RFC
adds plain sentences to the policy for each. It adds no new purpose and no new
processor we choose ourselves.

## Motivation

- RFC-0016 §2.1 requires an RFC for any change to the Privacy Policy.
- The overnight review (24 Dec, trust-4) found the gaps:
  - The policy says profile links are public, but the video link is private.
  - It says a session's call "is hosted by Google", which stops being true
    when a mentor uses their own link.
  - It doesn't mention outcome answers, reminders or what deletion does to a
    video link.
- Google's verification reviewer (#142) reads this policy against the app's
  behaviour, so it has to match before the code ships.

If we do nothing, #241 and #248 ship behaviour the policy doesn't describe.

## Proposal

The policy page (`src/app/(marketing)/privacy-policy/page.tsx`) changes as
below. This PR carries the edit; it goes live when this RFC is accepted.

| Section | Change |
|---|---|
| What we collect: Your profile | Adds "for mentors, an optional private meeting link". |
| What we collect: Mentoring activity | Adds "your answer to whether a session happened". |
| What we collect: Emails | Adds reminders before a session, and a note when a request expires. |
| What other people can see | New item: the meeting link goes only to the mentee of a confirmed session (session page, emails, calendar), never on the public profile. New item: the public "sessions held" count is based on the mentor's own answers; a mentee's answer is never shown and never changes it. |
| Who processes your data | New item: a mentor's own video service (Zoom, Teams…), whose terms apply to that call. Google Meet now applies "unless your mentor uses their own video link". |
| How long we keep it | Adds that deleting a mentor account removes their meeting link from the profile and from their sessions. |
| Updated date | Set to the date this merges. |

**Not a "significant change"** under the policy's own clause: no new purpose,
no new processor we choose, no new sharing beyond the people in the session.
So no email to users is needed; the page's date changes.

## Alternatives considered

1. **Ship the code first, update the policy later.** Rejected: the behaviour
   would be undocumented, and RFC-0016 §2.1 asks for the RFC first.
2. **Fold the policy edit into #241 and #248.** Rejected: it would bury a
   policy change inside feature PRs, and the two PRs land at different times.
3. **Email every user about the change.** Rejected as disproportionate: the
   change describes handling, it doesn't widen it.

## Risks & trade-offs

- **The public count is self-reported by the mentor** (ADR-0025). The policy
  says so plainly rather than implying it's verified.
- **A mentor's chosen video service is outside our control.** The policy
  points to that service's terms; we can't vouch for them.
- This is not legal advice. Natan decides whether to have counsel read it
  before Google verification.

## Open questions

- None blocking. If counsel reviews the policy later, this text is in scope.

## Outcome

Accepted by natos on 2026-12-24. The policy page change ships in the same PR
([#249](https://github.com/grasshopper-protocol/grsshppr/pull/249)), dated
24 December 2026, ahead of the code it describes: #241 (session outcomes,
ADR-0025) and #248 (video links and reminders, ADR-0026).
