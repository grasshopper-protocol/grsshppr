# RFC-0016: Lighter process: community-informed, founder-led

- **Status:** Accepted (2026-12-24)
- **Author:** natos
- **Created:** 2026-12-24
- **Discipline:** Product (governance change: amends AGENTS.md §2, §6 and GOVERNANCE.md)
- **Tracking issue:** [#232](https://github.com/grasshopper-protocol/grsshppr/issues/232)

## Summary

Keep everything open, and make most change cheaper. Anyone can propose and vote
in issues, and the maintainer decides and delivers. New features need an issue
with a short **design note**, not an RFC. RFCs are kept for the changes that are
hard to undo or that affect people's data and safety. The quality gates (tests,
coverage, typecheck, branch protection, docs in the same PR) don't change.

## Motivation

Grsshppr has one maintainer. Under [AGENTS.md](../../AGENTS.md) §6, any new
feature, schema change, design-system change or dependency needs an RFC, then an
ADR, then a PR. That made sense for a project expecting many contributors. For a
team of one, it costs more than it protects:

- **15 RFCs** have been written in about six months. Three of them
  ([RFC-0001](RFC-0001-mentor-visibility-ranking.md),
  [RFC-0007](RFC-0007-session-reschedule.md),
  [RFC-0008](RFC-0008-mentor-mentee-messaging.md)) have sat in Draft or
  Discussion for five months or more. The process is now where work waits.
- The December 2026 roadmap puts five pieces of work in Now. Under today's rules,
  most of them need a full RFC, even small ones like a report button.
- We've loosened the process once already for schema changes
  ([RFC-0013](RFC-0013-light-track-schema-changes.md)), because the RFC cost was
  steering designs toward worse workarounds. The same thing is happening for
  features.
- "Lazy stays lazy" (AGENTS.md §1.5) says the bar scales with blast radius. In
  practice, the table in §6 sets the bar by *category* ("new feature" means RFC),
  not by risk.

**Why now:** the roadmap's Now column is about to put several features through
this process at once. **If we do nothing:** the roadmap moves at the speed of
paperwork, or work starts happening around the process, which is worse.

## Proposal

### 1. Who decides

**Community-informed, founder-led.**

- The code, decisions, roadmap and reasoning stay **public**. Nothing moves to
  private channels.
- Anyone can propose a change, or vote on one (👍 on the issue), in Issues or
  Discussions. Votes inform priority; they don't decide it.
- The **lead maintainer decides** and writes the reason on the thread, including
  for a "no". Lazy consensus windows apply only to RFCs.
- When there are two or more active maintainers, this RFC is revisited (see
  Open questions).

### 2. Three tracks, by risk

| Track | What's in it | What it needs |
|---|---|---|
| **Trivial** | Bug fix, copy, in-place refactor, dependency patch | Issue + PR (unchanged) |
| **Feature** *(new)* | New user-facing feature or module, design-system additions and changes, a new dev-only dependency, a light-track schema change ([RFC-0013](RFC-0013-light-track-schema-changes.md)) | Issue with a **design note** + PR. An ADR only when we chose between real alternatives someone would later question. |
| **RFC** | See the list below | RFC → ADR → PR (unchanged) |

**An RFC is still required for:**

1. **Personal data:** collecting, storing or showing a new kind of personal data,
   or anything that changes the Privacy Policy.
2. **Safety and security:** authentication, permissions, abuse handling,
   anything that changes who can see or contact whom.
3. **Schema changes outside the light track:** drops, renames, retypes,
   `NOT NULL`, data rewrites, auth tables.
4. **A new runtime dependency.** Supply-chain risk
   ([ADR-0010](../../decisions/ADR-0010-supply-chain-hardening.md)) is the same
   whatever the team size.
5. **Breaking public API changes.**
6. **Governance**, and **reversing an accepted ADR.**

When unsure, pick the heavier track. An agent never picks the lighter track for
itself when in doubt: it asks the maintainer on the issue.

### 3. The design note

Five short headings, written in the issue body. The feature issue template gets
them.

- **Problem:** who has it, and how we know.
- **Proposal:** what changes for the user. A sketch, prototype link or
  screenshot is better than prose.
- **Touches:** data, emails, permissions, public pages, other features.
- **Alternatives:** two or three lines on what else we considered.
- **Done when:** how we'll know it worked.

### 4. What doesn't change

Tests and the coverage gate ([ADR-0011](../../decisions/ADR-0011-testing-gate.md)),
typecheck before push and branch protection for everyone
([ADR-0012](../../decisions/ADR-0012-change-safety-guardrails.md),
[ADR-0023](../../decisions/ADR-0023-branch-protection-for-everyone.md)),
generated migrations ([ADR-0003](../../decisions/ADR-0003-schema-migrations.md)),
docs in the same PR, traceability to an issue, and **no silent changes**.

### 5. What this means for the current roadmap

| Item | Track |
|---|---|
| Design the purposeful loop ([#229](https://github.com/grasshopper-protocol/grsshppr/issues/229)) | Feature (design work) |
| Meeting link and reminder ([#211](https://github.com/grasshopper-protocol/grsshppr/issues/211)) | Feature. The new column is light-track. |
| Record what happened, expire requests ([#230](https://github.com/grasshopper-protocol/grsshppr/issues/230)) | Feature. New enum values are light-track. |
| Report, block, hide ([#231](https://github.com/grasshopper-protocol/grsshppr/issues/231)) | **RFC** (safety, and a new kind of personal data: reports about people) |

## Alternatives considered

1. **Keep the current process.** Rejected: it's where work waits today, and a
   team of one can't change that by working harder.
2. **Close the project and work privately.** Rejected: openness is the trust
   argument, the contributor channel, and the build-in-public story. The problem
   is the ceremony, not the openness.
3. **Drop RFCs entirely; issues for everything.** Rejected: the changes in the
   RFC list are expensive to undo or affect people's data and safety. Those
   deserve a written proposal whatever the team size.
4. **Founder decides everything with no written reason.** Rejected: "no hidden
   decisions" stays. A one-line reason on the thread costs little and keeps
   decisions traceable.

## Risks & trade-offs

- **Fewer written alternatives.** A design note has two or three lines of
  alternatives where an RFC had a section. Mitigation: an ADR is still written
  whenever a real choice was made.
- **Founder as bottleneck and single point of judgement.** This is already true
  in practice; the RFC makes it explicit. Mitigation: reasons are written on the
  thread, and the model is revisited when a second maintainer joins.
- **Track creep:** risky work labelled "feature" to skip the RFC. Mitigation: the
  RFC list is explicit, and doubt means the heavier track.

## Open questions

- At what point does the community get a binding say? Proposal: revisit when
  there are two or more active maintainers, or 10 or more regular contributors.
- Should votes be counted formally, for example the most-voted issue each quarter
  gets a reply on whether and when? Not proposed now.

## Outcome

Accepted on 2026-12-24 by natos, the lead maintainer. Recorded as
[ADR-0024](../../decisions/ADR-0024-lighter-process.md). AGENTS.md,
GOVERNANCE.md, CONTRIBUTING.md and the feature issue template were amended in
[#238](https://github.com/grasshopper-protocol/grsshppr/pull/238).
