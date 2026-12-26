"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "@phosphor-icons/react";
import type { Session } from "@/types";
import { Button } from "@/components/ui/button";

const RATINGS = [1, 2, 3, 4, 5];

export function FeedbackPrompt({
  session,
  partner,
  saidHeld = false,
}: {
  session: Session & { mentorId: string };
  partner: { id: string; name: string; image: string | null };
  /** They already answered "Yes, it happened": go straight to the rating (#230). */
  saidHeld?: boolean;
}) {
  const router = useRouter();
  // First "Did it happen?" (#230), then the rating for sessions that did.
  const [step, setStep] = useState<"ask" | "rate" | "not_held">(saidHeld ? "rate" : "ask");
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // "sent": we just recorded it; "already": it was recorded earlier (e.g. another tab).
  const [sent, setSent] = useState<false | "sent" | "already">(false);
  const [error, setError] = useState<string | null>(null);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const thanksRef = useRef<HTMLParagraphElement>(null);
  const rateRef = useRef<HTMLParagraphElement>(null);
  // Set when they answer Yes here (not when they arrive already having said Yes),
  // so focus follows them to the rating question instead of being lost.
  const [answeredYes, setAnsweredYes] = useState(false);

  // Move keyboard focus to the confirmation so it's announced and not lost.
  useEffect(() => {
    if (sent || step === "not_held") thanksRef.current?.focus();
  }, [sent, step]);

  // After "Yes, it happened", the buttons that had focus are gone: move it to
  // the rating question (#230).
  useEffect(() => {
    if (answeredYes && step === "rate") rateRef.current?.focus();
  }, [answeredYes, step]);

  if (dismissed) return null;

  async function answer(held: boolean) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/outcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ held }),
      });
      // 409: answered already (e.g. another tab); the page refresh shows what was recorded.
      if (res.status === 409) {
        router.refresh();
      } else if (res.ok) {
        setAnsweredYes(held);
        setStep(held ? "rate" : "not_held");
      } else if (res.status < 500) {
        const body = await res.json().catch(() => null);
        setError(typeof body?.error === "string" ? body.error : "Couldn't save your answer.");
      } else {
        setError("Couldn't save your answer. Please try again.");
      }
    } catch {
      setError("Couldn't save your answer. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function submit() {
    if (rating === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, rating, comment: comment || undefined }),
      });
      // 409: already submitted (e.g. from another tab) — the outcome the user wanted.
      if (res.ok) {
        setSent("sent");
      } else if (res.status === 409) {
        setSent("already");
      } else if (res.status < 500) {
        const body = await res.json().catch(() => null);
        setError(typeof body?.error === "string" ? body.error : "Couldn't send your feedback.");
      } else {
        setError("Couldn't send your feedback. Please try again.");
      }
    } catch {
      setError("Couldn't send your feedback. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  // WAI-ARIA radio group: Right/Down next, Left/Up previous, Home/End first/last.
  function onStarKey(e: React.KeyboardEvent, n: number) {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? Math.min(n + 1, 5)
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? Math.max(n - 1, 1)
          : e.key === "Home"
            ? 1
            : e.key === "End"
              ? 5
              : null;
    if (next === null) return;
    e.preventDefault();
    setRating(next);
    starRefs.current[next - 1]?.focus();
  }

  const dateStr = new Date(session.endsAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const shown = hovered || rating;
  const questionId = `feedback-q-${session.id}`;

  if (step === "not_held") {
    return (
      <div className="rounded-lg border border-border bg-card p-4">
        <p ref={thanksRef} tabIndex={-1} role="status" className="text-sm font-medium outline-none">
          Thanks for letting us know. We&apos;ve noted that this session didn&apos;t happen.
        </p>
        <button
          onClick={() => {
            setDismissed(true);
            router.refresh();
          }}
          className="mt-2 text-sm text-muted-foreground hover:text-foreground"
        >
          Close
        </button>
      </div>
    );
  }

  if (step === "ask") {
    const askId = `outcome-q-${session.id}`;
    // The partner is the mentor when the viewer is the mentee.
    const viewerIsMentee = partner.id === session.mentorId;
    return (
      <div className="rounded-lg border border-border bg-card p-4">
        <p id={askId} className="text-sm font-medium">
          Did your session with {partner.name} on {dateStr} happen?
        </p>
        {viewerIsMentee && (
          <p className="mt-1 text-sm text-muted-foreground">
            Only Grsshppr sees your answer. It doesn&apos;t change anything on {partner.name}&apos;s profile.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div role="group" aria-labelledby={askId} className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => answer(true)} disabled={loading}>
            Yes, it happened
          </Button>
          <Button variant="outline" onClick={() => answer(false)} disabled={loading}>
            No, it didn&apos;t
          </Button>
          <Button variant="ghost" onClick={() => setDismissed(true)}>
            Not now
          </Button>
        </div>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
        <p ref={thanksRef} tabIndex={-1} role="status" className="text-sm font-medium outline-none">
          {sent === "already"
            ? `You've already rated your session with ${partner.name}. Thanks!`
            : `Thanks — you rated your session with ${partner.name} ${rating} out of 5.`}
        </p>
        <button
          onClick={() => {
            setDismissed(true);
            router.refresh();
          }}
          className="mt-2 text-sm text-muted-foreground hover:text-foreground"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
      <p id={questionId} ref={rateRef} tabIndex={-1} className="text-sm font-medium outline-none">
        How was your session with {partner.name} on {dateStr}?
      </p>
      <div
        className="mt-3 flex gap-1"
        role="radiogroup"
        aria-labelledby={questionId}
        onMouseLeave={() => setHovered(0)}
      >
        {RATINGS.map((n) => (
          <button
            key={n}
            ref={(el) => {
              starRefs.current[n - 1] = el;
            }}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            // Roving tabindex: one tab stop for the whole group.
            tabIndex={rating === n || (rating === 0 && n === 1) ? 0 : -1}
            onMouseEnter={() => setHovered(n)}
            onFocus={() => setHovered(0)}
            onClick={() => setRating(n)}
            onKeyDown={(e) => onStarKey(e, n)}
            className="rounded p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star
              size={24}
              weight={shown >= n ? "fill" : "regular"}
              className={shown >= n ? "text-amber-500" : "text-muted-foreground"}
            />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="mt-3 space-y-2">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Any thoughts? (optional)"
            rows={2}
            maxLength={1000}
            aria-label="Comment (optional)"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        {rating > 0 && (
          <button
            onClick={submit}
            disabled={loading}
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {loading ? "Sending…" : "Submit"}
          </button>
        )}
        <button
          onClick={() => setDismissed(true)}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
