# Governance

How decisions get made in Grasshopper, who makes them, and what happens when
people disagree. This is deliberately lightweight — process for *change*, not
bureaucracy for *work*.

## Principles

- **Open by default.** Decisions and their reasoning are public.
- **Three disciplines, equal weight.** Product, Design, and Engineering each
  have decision authority in their domain. None is support staff for another.
- **Traceable.** Every significant decision has an [ADR](../decisions); major
  ones start as an [RFC](../product/rfc).

## Roles

| Role | Who | What they do |
|------|-----|--------------|
| **Maintainer** | See [MAINTAINERS.md](MAINTAINERS.md) | Reviews and merges, records ADRs, owns a discipline (product / design / eng) |
| **Contributor** | Anyone | Opens issues, RFCs, design proposals, PRs |
| **Lead / tiebreaker** | Project founder | Final call when maintainers can't reach consensus |

## Decision rights

**Community-informed, founder-led**
([RFC-0016](../product/rfc/RFC-0016-lighter-process.md),
[ADR-0024](../decisions/ADR-0024-lighter-process.md)). Anyone can propose a
change or vote on one (👍 on the issue) in Issues or Discussions. Votes inform
priority; the lead maintainer decides and writes the reason on the thread,
including for a "no". This is revisited when there are two or more active
maintainers.

- **Trivial changes** (bug fixes, copy, in-place refactors, dependency patches):
  issue + PR. No RFC.
- **Features** (new user-facing feature or module, design-system changes,
  dev-only dependencies, light-track schema changes): an issue with a short
  design note, then a PR. An ADR when a real choice between alternatives was
  made.
- **RFC changes** (new personal data or Privacy Policy changes; safety,
  security, auth or permissions; schema changes outside the light track; new
  runtime dependencies; breaking public API changes; governance; reversing an
  accepted ADR): an RFC, then an ADR recorded by the maintainer who owns the
  relevant discipline.
- **Cross-discipline changes**: need sign-off from each affected discipline's
  maintainer.

## Merging to `main`

Branch protection applies to everyone, admins included
([ADR-0023](../decisions/ADR-0023-branch-protection-for-everyone.md)): the
required checks (`Analyze`, `quality`, `build`, `integration`) must pass and the
branch must be up to date. While there's one maintainer, no approving review is
required, because you can't approve your own PR. When a second maintainer joins,
one review is required again. If CI itself is broken, an admin may lift the rule
for a single merge and must record it in a post-mortem.

## How decisions are finalised

1. Proposal raised: an issue with a design note, or an RFC for the changes listed
   above.
2. Discussion in the open (the issue, the RFC PR thread, or GitHub Discussions).
3. For features, the lead maintainer decides on the thread. For RFCs, **lazy
   consensus** applies: if no maintainer objects within a reasonable window,
   the proposal is accepted.
4. The owning-discipline maintainer records the ADR. Done.

## Conflict resolution

1. Disagreement is worked out on the thread, in the open, with reasoning written
   down (not DM'd away).
2. If maintainers can't agree, the owning-discipline maintainer decides and
   records the dissent in the ADR's Consequences.
3. If it crosses disciplines or stays deadlocked, the lead/tiebreaker makes the
   final call — and writes down why.

No decision is resolved privately. The rationale is always recorded.

## Becoming a maintainer

Sustained, quality contribution across any layer (code, design, product, docs)
plus alignment with the project's principles. Existing maintainers propose and
agree by lazy consensus. Added to [MAINTAINERS.md](MAINTAINERS.md) and
`.github/CODEOWNERS`.
