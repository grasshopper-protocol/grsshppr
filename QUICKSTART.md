# Get Grasshopper running locally in 5 minutes

You’ll need Git, Node.js 22+, pnpm, OpenSSL and Docker with Compose.
Start Docker first. The app uses port 3000 and the local PostgreSQL service uses 5432.

## Set up a fresh checkout

```sh
git clone https://github.com/grasshopper-protocol/grsshppr.git
cd grsshppr
pnpm install --frozen-lockfile
cp .env.example .env.local
```

In `.env.local`, set `BETTER_AUTH_SECRET` to a fresh random value. Generate one
locally with `openssl rand -base64 32`. Keep the file private. Leave
`DATABASE_URL` pointing at the local Compose database.

## Start the app

```sh
docker compose up -d db
docker compose exec db pg_isready -U grasshopper -d grasshopper
```

Wait for `accepting connections` before continuing. Run the following only
against your fresh local database.

```sh
pnpm db:push
pnpm exec tsx src/lib/db/seed.ts  # Optional sample mentors
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Look for “The mentoring platform
that belongs to everyone” on the home page. For later sessions, start the
database and run `pnpm dev` again.
Stop the app with Ctrl+C and the database with `docker compose stop db`.

## Sign in to see sample mentors

The home page works without OAuth credentials. To see the seeded mentors on
`/explore`, sign in with a GitHub or Google OAuth app. For GitHub, set the
authorization callback URL to `http://localhost:3000/api/auth/callback/github`,
put `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env.local`, then restart
`pnpm dev`.

## Troubleshooting

- **Compose command missing?** If you have the standalone command, use
  `docker-compose` in place of `docker compose` throughout.
- **Database connection refused?** Check `docker compose ps`, then rerun the
  readiness check. If port 5432 is busy, check for another local PostgreSQL
  instance before proceeding.
- **Missing or short auth secret?** Check that `.env.local` is alongside
  `package.json`, that the secret has at least 32 characters and that you
  restarted `pnpm dev` after editing it.

## What’s next?

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the project structure, tests
and pull request workflow.
