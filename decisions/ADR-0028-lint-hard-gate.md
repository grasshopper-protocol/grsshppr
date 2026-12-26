# ADR-0028: Lint is a hard gate

- **Status:** Accepted
- **Date:** 2026-12-26
- **Discipline:** Engineering
- **Source RFC:** none. This is the follow-up [ADR-0012](ADR-0012-change-safety-guardrails.md)
  committed to; it carries out that decision rather than reversing it.

## Context

- [ADR-0012](ADR-0012-change-safety-guardrails.md) made typecheck a hard gate and
  kept lint advisory, because pre-existing lint errors would have blocked every
  commit. It committed to "promoting lint to a hard gate once the current debt
  is cleared".
- The debt is now cleared: #259 removed 13 of the 14 problems and #268 the last
  one (#258). `pnpm lint` reports zero problems on `main`.
- While lint is advisory, new problems land unnoticed and the debt comes back.

## Options considered

- **Keep lint advisory.** Pro: no friction. Con: the debt we just cleared returns,
  one PR at a time, and the signal stays noisy.
- **Hard gate in CI only.** Pro: no local friction. Con: contributors find out
  after pushing, which costs a CI cycle; it breaks the "green before push" rule
  ADR-0012 set.
- **Hard gate in CI and the pre-commit hook (chosen).** Pro: matches how
  typecheck already works, and a problem is caught before it leaves the machine.
  Con: a commit with a lint problem is blocked, with `--no-verify` as the
  recorded emergency escape.

## Decision

1. CI's `quality` job fails when `pnpm lint` fails (no `continue-on-error`).
   `quality` is already a required check on `main`, so a lint failure blocks merge.
2. `.githooks/pre-commit` blocks the commit when `pnpm lint` fails, the same way
   it does for typecheck.
3. AGENTS.md and ENGINEERING.md describe lint as a hard gate.

## Consequences

- **Easier:** the lint signal means something; problems are fixed where they are
  introduced, not in clean-up PRs.
- **Harder:** a commit can be blocked by a lint rule a contributor disagrees with.
  The answer is to change the rule in `eslint.config` in its own PR, not to
  bypass the hook.
- **Committed to:** keeping `main` at zero lint problems. A rule that produces
  noise is turned off or tuned explicitly, with a reason, rather than ignored.
- **Out of scope:** new lint rules or a stricter config.

## Links

- [ADR-0012](ADR-0012-change-safety-guardrails.md): change-safety guardrails
- #258, #259, #268: clearing the lint debt
