# ADR-0029: Explore lists active mentors first, with a daily rotation

- **Status:** Accepted
- **Date:** 2026-12-26
- **Discipline:** Product
- **Source RFC:** none — direct ([#31](https://github.com/grasshopper-protocol/grsshppr/issues/31)). Replaces the ranking model proposed in [RFC-0001](../product/rfc/RFC-0001-mentor-visibility-ranking.md), which was never accepted

## Context

Explore listed every mentor, oldest sign-up first. A mentee's first request
could go to someone with an empty profile, no bookable times or no activity for
months, and expire unanswered.

## Options

- **A 0–100 score with hidden ratings (RFC-0001).** Hard to explain. A mentor
  could pass with no bookable times, and private ratings would rank volunteers
  down in a way they can't see or answer.
- **Most recently active first.** Simple, but the busiest mentors stay on top,
  and re-saving a profile buys the first place.
- **Groups with a daily rotation.** Easy to explain, spreads requests, and
  can't be gamed for position.

## Decision

Explore orders mentors in four groups:

1. **Active:** taking new mentees and active in the last 45 days.
2. **Quiet:** taking new mentees, no activity in 45 days.
3. **Paused:** not taking new mentees.
4. **Incomplete:** missing a headline, a bio, an area of expertise or weekly
   availability.

Active means the mentor saved their profile or availability, held a session (by
their own answer, the same rule as the public count) or has a confirmed session
coming up. Inside a group the order changes once a day (UTC) and is the same
for everyone. Explore says so.

Ratings, mentees' private answers and sign-in records are never used. The
Privacy Policy doesn't cover sign-in records for this purpose.

Incomplete mentors are told on their dashboard that they're listed last, and
what's missing. They can't dismiss it while it's true.

**They are listed last rather than hidden, for now.** On 2026-12-26 only 3 of 7
mentors were complete. Hiding them is planned once at least 5 are.

## Consequences

- New mentors start in the active group, so they get a fair chance.
- A complete but quiet mentor moves up by saving their availability, which also
  confirms it's still right.
- The order is worked out when the page loads. Fine at this size; revisit if
  Explore needs paging.
- Follow-up: hide incomplete profiles, and update the dashboard message.

## Links

[#31](https://github.com/grasshopper-protocol/grsshppr/issues/31),
[RFC-0001](../product/rfc/RFC-0001-mentor-visibility-ranking.md),
[ADR-0025](ADR-0025-session-outcomes.md)
