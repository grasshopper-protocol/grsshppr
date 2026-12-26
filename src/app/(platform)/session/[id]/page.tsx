import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getSessionWithUsers, getMyFeedbackRating, getMyOutcome, getSessionsBetween } from "@/core/booking/queries";
import { PairHistory } from "@/core/booking/pair-history";
import { getProfileByUserId } from "@/core/profiles/queries";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { sessionStatusVariant } from "@/lib/status-badge";
import Link from "next/link";
import { ArrowLeft, VideoCamera } from "@phosphor-icons/react/dist/ssr";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SessionActions } from "./actions";
import { SessionNotes } from "@/modules/notes/session-notes";
import { FeedbackPrompt } from "@/core/booking/feedback-prompt";
import { feedbackState } from "@/lib/feedback-prompts";
import { LocalTime } from "@/components/local-time";
import { isTimeToJoin } from "@/lib/booking-dates";
import { sessionsInGoogleCalendar, shouldOfferCalendarConnect } from "@/modules/calendar/connection-queries";
import { SafetyActions } from "@/core/safety/safety-actions";
import { isDeletedUser } from "@/lib/account-deletion";

type Params = Promise<{ id: string }>;

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ history?: string }>;
}) {
  const { id } = await params;
  const showAllHistory = (await searchParams).history === "all";
  const authSession = await auth.api.getSession({ headers: await headers() });
  // Expired session: come back here after signing in (#161)
  if (!authSession) redirect(`/sign-in?callbackUrl=${encodeURIComponent(`/session/${id}`)}`);

  const data = await getSessionWithUsers(id);
  if (!data) notFound();

  const { session, mentor, mentee } = data;
  const userId = authSession.user.id;

  // Only participants can view
  if (session.mentorId !== userId && session.menteeId !== userId) {
    notFound();
  }

  const isMentor = session.mentorId === userId;
  const partner = isMentor ? mentee : mentor;
  const initials = partner.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  const now = new Date();
  const [inGoogleCalendar, canConnectCalendar, history] = await Promise.all([
    sessionsInGoogleCalendar(userId, [session.id]).then((s) => s.has(session.id)),
    shouldOfferCalendarConnect(authSession.user),
    getSessionsBetween(userId, partner.id, { exceptId: session.id, limit: showAllHistory ? 100 : 10 }),
  ]);

  const [myRating, myOutcome] =
    session.status === "completed"
      ? await Promise.all([getMyFeedbackRating(session.id, userId), getMyOutcome(session.id, userId)])
      : [null, null];
  const feedback = feedbackState({
    status: session.status,
    endsAt: end,
    partnerId: partner.id,
    hasGiven: myRating !== null,
    saidNotHeld: myOutcome === false,
    now,
  });

  return (
    <div>
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} />
        Back to dashboard
      </Link>

      <div className="mt-6 flex items-start gap-4">
        <Avatar className="h-16 w-16">
          <AvatarImage src={partner.image ?? undefined} alt={partner.name} />
          <AvatarFallback className="text-lg">{initials}</AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Session with {partner.name}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isMentor ? "You're mentoring" : "You're learning"}
          </p>
        </div>
      </div>


      {/* Two columns from lg (#283): details and actions in a sticky side panel; on mobile they come first */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:self-start">
          <div className="space-y-4 rounded-lg border border-border bg-card p-4">
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Date</span>
                <span>
                  <LocalTime value={start} options={{ weekday: "long", month: "long", day: "numeric", }} />
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Time</span>
                <span>
                  <LocalTime value={start} options={{ hour: "numeric", minute: "2-digit" }} />
                  {" – "}
                  <LocalTime value={end} options={{ hour: "numeric", minute: "2-digit" }} />
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={sessionStatusVariant(session.status)} className="text-xs">
                  {session.status}
                </Badge>
              </div>
            </div>
            {/* The Meet link created on the host's Google Calendar event (RFC-0012 §5) */}
            {/* Primary from 15 minutes before the start: it's the one thing to do then */}
            {session.status === "confirmed" && session.videoUrl?.startsWith("https://") && end > now && (
              <a
                href={session.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: isTimeToJoin(start, end, now) ? "default" : "outline", className: "w-full" }))}
              >
                <VideoCamera size={16} />
                Join video call
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
            <SessionActions
              sessionId={session.id}
              status={session.status}
              isMentor={isMentor}
              mentorSlug={isMentor ? undefined : (await getProfileByUserId(session.mentorId))?.slug}
              partnerName={partner.name}
              cancelReason={session.cancelReason}
              hasEnded={end <= now}
              inGoogleCalendar={inGoogleCalendar}
              canConnectCalendar={canConnectCalendar}
            />
          </div>
        </aside>

        <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-1">
          {/* Feedback prompt or the outcome line, when there is one */}
          <div className="space-y-6 empty:hidden">
            {/* Where the feedback email and bell prompt land (ADR-0018) */}
            {feedback === "open" && (
              <div>
                <FeedbackPrompt session={session} partner={partner} saidHeld={myOutcome === true} />
              </div>
            )}
            {feedback === "given" && (
              <p className="text-sm text-muted-foreground">
                You rated this session {myRating} out of 5. Thanks for your feedback.
              </p>
            )}
            {feedback === "not_held" && (
              <p className="text-sm text-muted-foreground">You told us this session didn&apos;t happen.</p>
            )}
            {session.status === "expired" && (
              <p className="text-sm text-muted-foreground">
                {isMentor
                  ? "This request expired before you responded."
                  : (
                    <>
                      This request expired before {partner.name} responded.{" "}
                      <Link href="/explore" className="underline underline-offset-2 hover:text-foreground">
                        Find another mentor
                      </Link>
                    </>
                  )}
              </p>
            )}
            {feedback === "closed" && (
              <p className="text-sm text-muted-foreground">Feedback for this session has closed.</p>
            )}
          </div>

          <div>
            <SessionNotes sessionId={session.id} />
          </div>

          <PairHistory
            sessionId={session.id}
            partnerName={partner.name}
            items={history.items}
            total={history.total}
            held={history.held}
            showingAll={showAllHistory}
          />

          {/* Report and block (RFC-0018): history stays visible after a block */}
          {!isDeletedUser(partner.id) && (
            <div className="border-t border-border pt-4">
              <SafetyActions userId={partner.id} name={partner.name} sessionId={session.id} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
