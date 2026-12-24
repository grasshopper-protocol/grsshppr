# ADR-0024: Lighter process: community-informed, founder-led

- **Status:** Proposed
- **Date:** 2026-12-24
- **Discipline:** Product
- **Source RFC:** [RFC-0016](../product/rfc/RFC-0016-lighter-process.md)

## Context

Grsshppr has one maintainer. [AGENTS.md](../AGENTS.md) §6 required an RFC for
every new feature, schema change, design-system change and dependency. RFCs
have become where work waits: three have sat in Draft or Discussion for five
months or more. The December 2026 roadmap would put most of its Now column
through a full RFC. [RFC-0013](../product/rfc/RFC-0013-light-track-schema-changes.md)
already loosened the rule for small schema changes for the same reason.

## Options

1. **Keep the current process.** Most thorough, but it's the bottleneck and a
   team of one can't fix that by working harder.
2. **Close the project and work privately.** Fastest, but it gives up the trust,
   contributor channel and build-in-public story that openness provides.
3. **Issues for everything; no RFCs.** Cheap, but under-protects the changes
   that are hard to undo or that affect people's data and safety.
4. **Tracks by risk, founder decides (chosen).** Features need an issue with a
   design note. RFCs are kept for personal data, safety and security,
   non-light-track schema changes, runtime dependencies, breaking API changes,
   governance and reversing ADRs. Everything stays public.

## Decision

Option 4. Decision-making is **community-informed, founder-led**: anyone can
propose and vote in issues, and the lead maintainer decides and writes the
reason on the thread. Change goes through one of three tracks (trivial,
feature, RFC), as set out in RFC-0016 §2. A design note has five headings:
problem, proposal, touches, alternatives, done when. When unsure, the heavier
track applies. Quality gates are unchanged.

## Consequences

- Most roadmap work (#229, #211, #230) moves without an RFC. Report, block and
  hide (#231) still needs one.
- AGENTS.md §1, §2 and §6, GOVERNANCE.md, CONTRIBUTING.md, the RFC index and the
  feature issue template are amended in the same PR.
- Fewer written alternatives per change. An ADR is still written whenever a real
  choice was made.
- The founder is explicitly the decision-maker and single point of judgement.
  Revisit when there are two or more active maintainers.

## Links

- RFC: [RFC-0016](../product/rfc/RFC-0016-lighter-process.md)
- Issue: [#232](https://github.com/grasshopper-protocol/grsshppr/issues/232)
- Related: [ADR-0019](ADR-0019-light-track-schema-changes.md) (light track),
  [ADR-0023](ADR-0023-branch-protection-for-everyone.md) (branch protection)
