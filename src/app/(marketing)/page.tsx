import Link from "next/link";
import { ArrowRight, CalendarCheck, GithubLogo, HandHeart } from "@phosphor-icons/react/dist/ssr";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { BuiltWith } from "@/components/built-with";
import { GrowthRings } from "@/components/growth/growth-rings";
import { RingGlyph } from "@/components/growth/ring-glyph";
import { HeadStart } from "@/components/growth/head-start";
import { SeedlineWide } from "@/components/growth/seedline";

// Growth rings, direction C (#289): one ring per session. The homepage tells
// that story out loud; the app keeps it quiet (DESIGN.md, "Growth rings").
export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className="flex flex-col overflow-hidden">
      {/* ── Hero: rings grow out from the sprout, one per session ── */}
      <section className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-12 px-6 pb-24 pt-16 sm:pt-20">
        <div className="min-w-0 flex-[1_1_420px]">
          <p className="text-sm font-medium uppercase tracking-wider text-success-text">Free · Open source · Community-owned</p>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-6xl">
            The mentoring platform that belongs to everyone
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted-foreground">
            Mentoring for tech &amp; design professionals who believe knowledge
            should be shared, not sold. Set a goal, meet with purpose, and grow
            session by session.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            {session ? (
              <>
                <Link href="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                  Go to dashboard
                  <ArrowRight size={16} />
                </Link>
                <Link href="/explore" className="inline-flex h-12 items-center gap-2 rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary">
                  Explore mentors
                </Link>
              </>
            ) : (
              <>
                <Link href="/sign-up" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                  Find a mentor
                  <ArrowRight size={16} />
                </Link>
                <Link href="/sign-up" className="inline-flex h-12 items-center gap-2 rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary">
                  <HandHeart size={16} />
                  Become a mentor
                </Link>
              </>
            )}
          </div>
        </div>
        <figure className="m-0 mx-auto w-full max-w-[520px] min-w-0 flex-[1_1_380px]">
          <GrowthRings />
          <figcaption className="mt-2 text-center text-sm font-medium text-success-text">
            ↑ Every session adds a ring
          </figcaption>
        </figure>
      </section>

      {/* ── Why we built this ── */}
      <section className="border-t border-border px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm font-medium uppercase tracking-wider text-success-text">Why we built this</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl max-w-2xl">Mentoring shouldn&apos;t have a paywall</h2>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">
            Most mentoring platforms charge hundreds per month, flood you with
            thousands of unvetted profiles, or reduce mentoring to a single
            transactional call. We think that&apos;s broken.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-7">
            <RingGlyph count={1} size={56} />
            <h3 className="mt-5 text-lg font-semibold text-foreground">Always free</h3>
            <p className="mt-2 text-muted-foreground">Mentors volunteer their time.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-7">
            <RingGlyph count={2} size={56} />
            <h3 className="mt-5 text-lg font-semibold text-foreground">Sessions link to goals</h3>
            <p className="mt-2 text-muted-foreground">Not isolated calls.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-7">
            <RingGlyph count={3} size={56} />
            <h3 className="mt-5 text-lg font-semibold text-foreground">Open source, community-owned</h3>
            <p className="mt-2 text-muted-foreground">No investor pressure.</p>
          </div>
          </div>
        </div>
      </section>

      {/* ── How it works: each step adds a ring ── */}
      <section className="border-t border-border bg-card px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm font-medium uppercase tracking-wider text-success-text">How it works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">From one call to a journey</h2>
          <div className="relative mt-14">
            <div aria-hidden className="absolute left-8 right-8 top-8 hidden h-0.5 bg-growth-ring sm:block" />
            <ol className="relative grid gap-10 sm:grid-cols-3">
            <li className="flex flex-col gap-1">
              <RingGlyph count={1} size={64} className="bg-card" />
              <p className="mt-4 text-sm font-medium text-success-text">Step 1</p>
              <h3 className="text-lg font-semibold text-foreground">Browse mentors</h3>
              <p className="text-muted-foreground">
                Filter by expertise, experience, and availability. Every mentor is
                a volunteer who wants to help.
              </p>
            </li>
            <li className="flex flex-col gap-1">
              <RingGlyph count={2} size={64} className="bg-card" />
              <p className="mt-4 text-sm font-medium text-success-text">Step 2</p>
              <h3 className="text-lg font-semibold text-foreground">Book a free session</h3>
              <p className="text-muted-foreground">
                Pick a time that works. Each session has collaborative notes that
                persist — creating continuity across conversations.
              </p>
            </li>
            <li className="flex flex-col gap-1">
              <RingGlyph count={3} size={64} className="bg-card" />
              <p className="mt-4 text-sm font-medium text-success-text">Step 3</p>
              <h3 className="text-lg font-semibold text-foreground">Track your growth</h3>
              <p className="text-muted-foreground">
                Set goals, link sessions to them, and see your progress over time.
                One-off calls become a journey.
              </p>
            </li>
            </ol>
          </div>

        {/* Calendar (RFC-0012): what we do with Google data, stated where Google's reviewers and users look */}
        <div id="calendar" className="mt-14 flex max-w-3xl gap-4 rounded-lg border border-border bg-background p-5">
          <CalendarCheck size={24} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-foreground">Sessions in your calendar</h3>
            <p className="text-sm text-muted-foreground">
              Subscribe to your sessions from any calendar app with a private link. Or connect Google Calendar:
              when a session is confirmed, Grsshppr adds it to your own calendar as a private event with the
              session&apos;s video link (Google Meet, or your mentor&apos;s own link), updates it if it changes, and
              removes it if it&apos;s cancelled. We only touch
              the events we create — we never read your other events or add anyone&apos;s email address — and
              you can disconnect at any time in Settings.
            </p>
            <Link href="/privacy-policy" className="text-sm font-medium text-foreground underline-offset-4 hover:underline">
              How we handle your calendar data
            </Link>
          </div>
        </div>
        </div>
      </section>

      {/* ── For mentors ── */}
      <section className="border-t border-border px-6 py-24">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-14">
          <div className="min-w-0 flex-[1_1_420px]">
            <p className="text-sm font-medium uppercase tracking-wider text-success-text">For mentors</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Share what took you years to learn</h2>
            <p className="mt-4 max-w-lg text-lg text-muted-foreground">
              You remember what it was like starting out — the questions nobody
              answered, the mistakes you had to learn from alone. Give someone
              else a shorter path.
            </p>
            <ul className="mt-7 space-y-3.5 text-foreground">
              <li className="flex items-start gap-3">
                <RingGlyph count={2} size={20} className="mt-0.5" />
                Set your availability. Mentees book around your schedule.
              </li>
              <li className="flex items-start gap-3">
                <RingGlyph count={2} size={20} className="mt-0.5" />
                See the impact you make through completed goals attributed to you.
              </li>
              <li className="flex items-start gap-3">
                <RingGlyph count={2} size={20} className="mt-0.5" />
                No commitments. Mentor when you can, pause when you can&apos;t.
              </li>
            </ul>
            <Link href="/sign-up" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 mt-8">
              <HandHeart size={16} />
              Start mentoring
            </Link>
          </div>
          <HeadStart className="mx-auto w-full max-w-[520px] min-w-0 flex-[1_1_380px]" />
        </div>
      </section>

      {/* ── Open source: the page's one dark band ── */}
      <section className="bg-grass-900 px-6 py-24 text-grass-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8">
          <div className="min-w-0 flex-[1_1_480px]">
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Open source. Free forever.
            </h2>
            <p className="mt-4 max-w-xl text-lg">
              Grsshppr is MIT-licensed and community-built. No premium tiers, no
              investor pressure, no rug pulls. The code is yours to read, run,
              and improve.
            </p>
          </div>
          <a
            href="https://github.com/grasshopper-protocol/grsshppr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center gap-2 rounded-md bg-grass-50 px-6 text-sm font-medium text-grass-900 transition-colors hover:bg-white"
          >
            <GithubLogo size={18} />
            View on GitHub
          </a>
          {/* ponytail: contributor avatars hidden until we have more people.
              Uncomment when ready:
          <div className="mt-4">
            <p className="mb-3 text-sm text-muted-foreground">Built by</p>
            <a href="https://github.com/grasshopper-protocol/grsshppr/graphs/contributors" target="_blank" rel="noopener noreferrer">
              <img src="https://contrib.rocks/image?repo=grasshopper-protocol/grsshppr&anon=0&columns=8" alt="Grsshppr contributors" className="mx-auto max-w-xs" loading="lazy" />
            </a>
          </div>
          */}
        </div>
      </section>

      {/* ── Final CTA: the seedline closes the page ── */}
      <section className="relative px-6 pb-48 pt-28 text-center">
        <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Mentoring should be free.
          <br />
          Help us prove it.
        </h2>
        <p className="mx-auto mt-5 max-w-lg text-lg text-muted-foreground">
          Whether you&apos;re looking for guidance, ready to give back, or
          want to contribute code — there&apos;s a place for you here.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          {session ? (
            <Link href="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
              Go to dashboard
              <ArrowRight size={16} />
            </Link>
          ) : (
            <Link href="/sign-up" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
              Join Grsshppr
              <ArrowRight size={16} />
            </Link>
          )}
          <a
            href="https://github.com/grasshopper-protocol/grsshppr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center gap-2 rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <GithubLogo size={16} />
            Star on GitHub
          </a>
        </div>
        <SeedlineWide className="absolute inset-x-0 bottom-0" />
      </section>

      {/* ── Built with open tools ── */}
      <BuiltWith />
    </div>
  );
}
