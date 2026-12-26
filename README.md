# Grasshopper

[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/grasshopper-protocol/grsshppr/badge)](https://scorecard.dev/viewer/?uri=github.com/grasshopper-protocol/grsshppr)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/13606/badge)](https://www.bestpractices.dev/projects/13606)

Open-source mentoring platform for tech & design professionals.

## Why Grasshopper

Existing mentoring platforms are either overwhelming (38K+ unvetted mentors), expensive ($150–360/month), or lack purpose beyond a single call. Grasshopper exists because mentoring should be free, intentional, and beautiful.

**Free forever.** Mentors volunteer their time. No paywalls, no premium tiers.  
**Purposeful.** Sessions are tied to goals, not isolated events.  
**Minimal.** Every feature earns its place. No bloat.

## Core Features

### 1. Mentor Profiles + Discovery
Browse mentors by expertise, experience level, and availability. Profiles are minimal: who you are, what you know, when you're free.

### 2. Session Booking + Shared Notes
Book 1:1 sessions with a mentor. Each session has collaborative notes that persist — creating continuity across conversations. Every session page also lists your other sessions with the same person — date, linked goals and the start of their notes — so either of you can pick up where you left off (#225).

### 3. Goal-based Progress Tracking *(opt-in module)*
Mentees define goals. Sessions link to goals. Progress is visible over time. This turns one-off calls into a journey.

### 4. Report, Block and Pause
Anyone can report or block someone from their profile or a shared session. Blocks are silent and work both ways; reports go only to the operator, who can pause an account while they look into it ([RFC-0018](product/rfc/RFC-0018-report-block-hide.md)). See [Safety operations](#safety-operations).

## Architecture

Grasshopper is modular by design:

- **Core** — Profiles + Booking (ships with every instance)
- **Modules** — Notes, Goals (opt-in, activated per mentoring pair)

Each module is self-contained. The platform works without modules enabled; modules enhance committed mentoring relationships.

## Auth

Passwordless by design — sign in with GitHub, Google, or a passkey. No passwords,
no resets, no credential stuffing. See
[ADR-0002](decisions/ADR-0002-passwordless-auth.md).

## Status

🦗 **Beta** — Feature-complete, hardening.

## Tech Stack

Next.js 16 · TypeScript · Tailwind CSS v4 · Drizzle ORM · PostgreSQL · Better Auth · Phosphor Icons · shadcn/ui

## Getting Started

Follow the [local quickstart](QUICKSTART.md) for a fresh checkout, database readiness checks and troubleshooting.

### One-click (Codespaces / Dev Container)

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/grasshopper-protocol/grsshppr)

Open in Codespaces, or locally with VS Code + Docker via **Reopen in Container**. The dev container installs deps, starts PostgreSQL, applies the schema, and seeds mentors. Then run `pnpm dev` and visit http://localhost:3000 — hot reload included.

### Manual

```bash
# Prerequisites: Node.js 22+, pnpm, Docker

pnpm install
cp .env.example .env.local    # Then fill in BETTER_AUTH_SECRET
docker compose up -d          # Starts PostgreSQL
pnpm db:push                  # Apply schema to DB
pnpm db:seed                  # Optional: populate sample mentors
pnpm dev                      # http://localhost:3000
```

See [ENGINEERING.md](ENGINEERING.md) for architecture guidance and [DESIGN.md](DESIGN.md) for visual direction.

## Deployment

### Vercel (recommended)

1. Push the repo to GitHub
2. Import the project on [vercel.com/new](https://vercel.com/new)
3. Set these environment variables:

| Variable | Required | Notes |
|----------|----------|-------|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon, Supabase, Railway, etc.) |
| `BETTER_AUTH_SECRET` | Yes | At least 32 characters: `openssl rand -base64 32`. The app refuses to start without it, since it signs sign-in cookies and email links. |
| `BETTER_AUTH_URL` | Yes | Your production URL (e.g. `https://www.grsshppr.org`) |
| `GITHUB_CLIENT_ID` | No | GitHub OAuth app ID |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth app secret |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret |
| `RESEND_API_KEY` | No | Resend API key for transactional emails. Without it in production no email is sent (feedback prompts stay in-app only) |
| `OPERATOR_EMAIL` | No | Where reports go: a safety inbox you read. Unset = the legal contact on the Privacy Policy ([RFC-0018](product/rfc/RFC-0018-report-block-hide.md)) |
| `CRON_SECRET` | **Yes, for scheduled jobs** | Shared secret Vercel sends to the cron endpoints (`openssl rand -hex 32`). Without it the jobs refuse every call and never run |
| `CALENDAR_SYNC_ENABLED` | No | `true` turns on Google Calendar sync ([RFC-0012](product/rfc/RFC-0012-calendar-integration.md)). Off unless this and the three below are all set |
| `GOOGLE_CALENDAR_CLIENT_ID` | With sync | OAuth client for the calendar connection (can be the same Google project as sign-in). Redirect URI: `${BETTER_AUTH_URL}/api/calendar/callback/google` |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | With sync | Its secret |
| `CALENDAR_TOKEN_ENC_KEY` | With sync | Encrypts stored Google tokens: 32 bytes, `openssl rand -base64 32`. A malformed key stops sync loudly. Keep it: losing it means everyone must reconnect |
| `CALENDAR_TOKEN_ENC_KEY_PREVIOUS` | No | The old key during a rotation (decrypt only); tokens move to the new key as they're used |
| `CALENDAR_SYNC_ALLOWED_USERS` | No | Comma-separated emails allowed to connect, for testing before Google verifies your OAuth app. Unset = everyone |

4. Deploy — Vercel auto-detects Next.js

After first deploy, run `pnpm db:migrate` against your production database to
apply committed migrations. Never use `db:push` against production — see
[ADR-0003](decisions/ADR-0003-schema-migrations.md). To apply migrations
automatically on every merge, set the `MIGRATION_DATABASE_URL` secret for the
**DB Migrate** GitHub Action (`.github/workflows/db-migrate.yml`).

**Scheduled jobs** (`vercel.json`, once a day on Vercel's Hobby plan):

| Job | When (UTC) | What it does |
|-----|------------|--------------|
| `/api/sessions/auto-complete` | 00:00 | Marks confirmed sessions that ended over 24h ago as completed (the time has passed; whether it *happened* is each participant's answer), expires requests the mentor didn't answer by the session's start or within 7 days, telling the mentee ([ADR-0025](decisions/ADR-0025-session-outcomes.md)), and deletes reports resolved more than 12 months ago ([ADR-0027](decisions/ADR-0027-report-block-hide.md)) |
| `/api/feedback/nudge` | 09:00 | Reminds both people of every confirmed session starting 12–38 hours later (#211), then sends each participant of a recently completed session one feedback prompt. Both go in-app and by email, at most once each ([ADR-0017](decisions/ADR-0017-feedback-prompt-once.md)) |
| `/api/calendar/drain` | 03:00 | Backstop for Google Calendar sync: pushes any session changes the instant sync didn't finish (retries, outages). A no-op unless calendar sync is on |

All require `CRON_SECRET` and are safe to run again by hand (`GET` or `POST`
with `Authorization: Bearer $CRON_SECRET`).

### Safety operations

Each report is emailed to `OPERATOR_EMAIL` with its id. The reported person is
never told. To pause someone, run against production with its `DATABASE_URL`
(and `RESEND_API_KEY`, so cancelled sessions send their usual notice):

```bash
pnpm ops:hide <profile-slug> --report <report-id> --note "why"   # pause; upcoming sessions stay
pnpm ops:hide <profile-slug> --cancel-upcoming                  # pause and cancel what's upcoming
pnpm ops:unhide <profile-slug>
```

A paused mentor can't be found or booked; a paused mentee can't book. They see
a banner in the app; email them why, as the Terms promise.

### Self-Hosting (Docker)

```bash
# Build and run with Docker Compose
BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
  docker compose -f docker-compose.prod.yml up -d --build

# Apply migrations to the database
docker compose -f docker-compose.prod.yml exec app \
  npx drizzle-kit migrate
```

The app runs on `http://localhost:3000`. See `Dockerfile` for the multi-stage build.

Docker has no scheduler: call the jobs above once a day from your host's cron,
e.g. `curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/calendar/drain`.

## Contributing

- **Get the code** — clone or fork the repo; see [Getting Started](#getting-started) above for local setup.
- **Report a bug** — [open an issue](https://github.com/grasshopper-protocol/grsshppr/issues/new?template=bug.md) using the bug template. Bugs are auto-escalated for triage and ownership by @natos.
- **Request a feature** — [open a feature issue](https://github.com/grasshopper-protocol/grsshppr/issues/new?template=feature.md) or start a [Discussion](https://github.com/grasshopper-protocol/grsshppr/discussions).
- **Contribute** — read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions, PR guidelines, and the current feedback workflow.
- **Response target** — we aim to acknowledge new issues within two weeks, with urgent regressions handled faster when the impact is clear.

AI agents: read [AGENTS.md](AGENTS.md) for how to operate (RFCs, ADRs, traceability) and [ENGINEERING.md](ENGINEERING.md) before writing any code.

## Working in the Open

Grasshopper is a fully open product — not just open source. Code, specs, design,
decisions, and roadmap are all public.

- **Roadmap** — [product/roadmap](product/roadmap/README.md) (now / next / later)
- **Propose a change** — [RFCs](product/rfc/README.md) for anything major
- **Why things are the way they are** — [decisions](decisions/README.md) (ADRs)
- **Who decides** — [governance](governance/GOVERNANCE.md)
- **How humans + agents operate** — [AGENTS.md](AGENTS.md)

Contributions are welcome across every layer — product, design, and engineering.

## Contributors

<a href="https://github.com/grasshopper-protocol/grsshppr/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=grasshopper-protocol/grsshppr" />
</a>

Built in collaboration with [Claude](https://claude.ai) — an AI pair-programming partner that helped architect, code, and refine Grasshopper from first commit to beta.

## License

[MIT](LICENSE)
