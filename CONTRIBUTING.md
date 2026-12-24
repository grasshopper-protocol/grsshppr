# Contributing to Grasshopper

Thanks for your interest in contributing. Grasshopper is an open-source mentoring platform for tech & design professionals.

## Finding work

You don't have to be a coder. Code, design, product, and docs are equal layers
(see [AGENTS.md](AGENTS.md)).

- **New here?** Start with [First-time contributors](#first-time-contributors), then browse
  [`good first issue`](https://github.com/grasshopper-protocol/grsshppr/labels/good%20first%20issue)
  — small, self-contained, well-described tasks meant for a first PR.
- **Want something meatier?** [`help wanted`](https://github.com/grasshopper-protocol/grsshppr/labels/help%20wanted)
  marks issues we'd love a hand with.
- **Have an idea?** Open an issue or a [Discussion](https://github.com/grasshopper-protocol/grsshppr/discussions);
  it gets triaged into a [roadmap horizon](product/roadmap). Features start as an
  issue with a short design note; changes to personal data, safety, security,
  runtime dependencies or governance start as an [RFC](product/rfc).
- **Design or product, not code?** Open a **Design proposal** issue — see
  [design/](design/README.md) and the component inventory in
  [design/patterns/](design/patterns/README.md).

### First-time contributors

Welcome! We're glad you're here. **No experience? No problem!** Contributions
don't have to be code — docs, design, product ideas, and feedback all help make
Grasshopper better.

Here's how to make your first pull request:

1. Pick a small task from the
   [`good first issue` list](https://github.com/grasshopper-protocol/grsshppr/labels/good%20first%20issue).
2. Read the issue and leave a comment if you'd like to work on it or have
   questions. If you have an idea of your own, open an issue first so we can
   discuss the scope.
3. Fork the repository, clone your fork, and create a branch for your change.
4. Make the change, following the guidance in this document. Run `pnpm verify`
   before you push.
5. Push your branch to your fork and open a pull request against `main`.
   Describe what you changed and link the issue.
6. Respond to review feedback, then celebrate your first contribution!

Need a hand? Start a conversation in
[GitHub Discussions](https://github.com/grasshopper-protocol/grsshppr/discussions),
or ping [@natos](https://github.com/natos). We're happy to help you get started.

### Feedback and issue handling

- **Default channel:** use GitHub Issues for bugs, enhancements, and product feedback.
- **Bugs:** bug reports are auto-escalated for triage and ownership by @natos.
- **Response target:** we aim to acknowledge new issues within two weeks, with urgent regressions handled faster when the impact is clear.
- **Enhancements:** feature ideas and small improvements are tracked as issues first; larger or architectural changes may be promoted to an RFC.
- **Not sure what it is?** Open an issue and we will classify it during triage.

### Labels

| Label | Meaning |
|-------|---------|
| `good first issue` | Small, scoped, newcomer-friendly. Start here. |
| `help wanted` | We'd welcome a contributor picking this up. |

## Contributor ladder

Reputation is earned in the open, across any layer:

1. **Contributor** — anyone who opens an issue, RFC, design proposal, or PR.
2. **Trusted contributor** — a track record of merged, on-principle work; gets
   the benefit of the doubt in review and can triage issues.
3. **Maintainer** — sustained, quality contribution plus alignment with the
   project's principles; reviews and merges, records ADRs, owns a discipline.
   Existing maintainers propose and agree by lazy consensus, then add you to
   [MAINTAINERS.md](governance/MAINTAINERS.md) and `.github/CODEOWNERS`.

See [governance/GOVERNANCE.md](governance/GOVERNANCE.md) for decision rights and
how disagreements are resolved.

## Prerequisites

- **Node.js 22+**
- **pnpm** (`corepack enable`)
- **Docker** (for PostgreSQL)

## Local Setup

```bash
git clone https://github.com/grasshopper-protocol/grsshppr.git
cd grsshppr
pnpm install
cp .env.example .env.local       # Then fill in BETTER_AUTH_SECRET
docker compose up -d              # Starts PostgreSQL
pnpm db:push                     # Apply schema
pnpm db:seed                     # Optional: populate sample mentors
pnpm dev                         # http://localhost:3000
```

## Project Structure

```
src/
├── app/                  # Next.js App Router (pages + API routes)
│   ├── (marketing)/      # Public pages (landing, sign-in, sign-up)
│   ├── (platform)/       # Authenticated pages (dashboard, explore, session, settings)
│   └── api/              # REST endpoints
├── core/                 # Core domain logic
│   ├── profiles/         # Mentor/mentee profiles, discovery queries
│   └── booking/          # Session scheduling, status management
├── modules/              # Opt-in features (can be disabled independently)
│   ├── notes/            # Shared session notes
│   └── goals/            # Goal tracking
├── components/           # Shared UI (shadcn/ui primitives, theme toggle, nav)
└── lib/                  # DB client, auth config, utilities
```

Read [AGENTS.md](AGENTS.md) for how change happens (RFCs, ADRs, traceability), [ENGINEERING.md](ENGINEERING.md) for architecture rules, and [DESIGN.md](DESIGN.md) for visual direction.

## Code Conventions

- **Files:** `kebab-case`
- **Components:** `PascalCase`
- **Functions/variables:** `camelCase`
- **DB tables/columns:** `snake_case`
- **URLs/routes:** `kebab-case`

### Key Principles

- **YAGNI** — don't build it until it's needed
- **Boring over clever** — readable code wins
- **Deletion over addition** — solve problems by removing complexity
- **No premature abstractions** — abstract only when the third instance appears
- **Co-locate related code** — component + its logic + its tests belong together

### Testing

Non-trivial logic gets at least one test (Node's built-in runner, no framework). Run
`pnpm test` locally, or `pnpm test:coverage` to check the coverage gate. If your logic is
buried in a route or component, extract the pure part into a helper under `src/lib` (see
`booking-dates.ts`, `slug.ts`) and test that. Both run in CI and must pass before merge.
Trivial one-liners don't need tests.

If your change depends on how the database behaves (transactions, constraints,
cascades, concurrent requests), add an integration test in `integration/`. To run
them locally you need a **disposable** database whose name contains `test` — the
suite empties it:

```bash
docker compose up -d                       # the local Postgres
docker compose exec db createdb -U grasshopper grasshopper_test
export INTEGRATION_DATABASE_URL=postgresql://grasshopper:grasshopper@localhost:5432/grasshopper_test
DATABASE_URL=$INTEGRATION_DATABASE_URL pnpm db:migrate
pnpm test:integration
```

CI runs them on every PR regardless.

### Error Handling

Validate at system boundaries (API inputs, form submissions). Don't defensively code against impossible states.

## Module System

The platform has two layers:

- **Core** (`src/core/`) — profiles + booking. Always active.
- **Modules** (`src/modules/`) — notes, goals. Opt-in features.

**Rules:**
- Core works without any modules enabled
- Modules depend on core but **never on each other**
- A module can be disabled without breaking anything
- No cross-module imports

### Adding a New Module

1. Create `src/modules/<name>/queries.ts` for data access
2. Create API routes under `src/app/api/<name>/`
3. Create UI components in `src/modules/<name>/`
4. Wire into existing pages (e.g., dashboard, session detail)
5. Ensure it can be removed without breaking core or other modules

## Pull Requests

- Keep PRs small — one feature or fix per PR
- Run `pnpm build` before submitting (must pass clean)
- Include a brief description of what changed and why
- Follow existing patterns — don't introduce new libraries without discussion

## What NOT to Contribute

These are intentional constraints (see AGENTS.md):

- Auth providers beyond Better Auth (passwordless: GitHub + Google + passkey)
- Analytics, tracking, or telemetry
- i18n/l10n scaffolding
- CSS libraries beyond Tailwind
- Abstractions for "future flexibility"
- Comments explaining obvious code

## AI Contributors

Read [AGENTS.md](AGENTS.md) before doing anything — it defines how change happens
(open by default, RFC before major changes, decisions traceable as ADRs, no
silent changes). Then read [ENGINEERING.md](ENGINEERING.md) for architecture
rules, naming conventions, the data model, and explicit constraints.

## License

MIT — see [LICENSE](LICENSE).
