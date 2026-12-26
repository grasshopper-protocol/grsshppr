"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, ArrowsClockwise } from "@phosphor-icons/react";
import type { Session } from "@/types";

export function MenteeRequestRow({
  session,
  partner,
  mentorSlug,
}: {
  session: Session;
  partner: { id: string; name: string; image: string | null };
  mentorSlug?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  // Both actions withdraw the request, so each asks first (as the session page does, #209)
  const [confirming, setConfirming] = useState<"cancel" | "reschedule" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const initials = partner.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const start = new Date(session.startsAt);
  const dateStr = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const timeStr = start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  async function withdraw(cancelReason: string): Promise<boolean> {
    setError(null);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", cancelReason }),
    }).catch(() => null);
    if (!res?.ok) {
      setLoading(null);
      setError("Couldn't cancel the request. Try again.");
      return false;
    }
    return true;
  }

  async function handleCancel() {
    setLoading("cancel");
    if (!(await withdraw("Cancelled by mentee"))) return;
    router.refresh();
  }

  async function handleReschedule() {
    setLoading("reschedule");
    if (!(await withdraw("Rescheduled"))) return;
    if (mentorSlug) {
      router.push(`/mentor/${mentorSlug}`);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-3">
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
      <Link href={`/session/${session.id}`}>
        <Avatar className="h-11 w-11">
          <AvatarImage src={partner.image ?? undefined} alt={partner.name} />
          <AvatarFallback className="text-xs">{initials}</AvatarFallback>
        </Avatar>
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{partner.name}</p>
        <p className="text-xs text-muted-foreground">
          {dateStr} at {timeStr}
        </p>
      </div>
      </div>
      {/* On small screens status and actions drop to a second line, under the name */}
      <div className="flex flex-wrap items-center gap-1 pl-14 sm:pl-0">
      <Badge variant="secondary" className="text-xs bg-yellow-500/10 text-yellow-600 dark:text-yellow-400">
        Awaiting confirmation
      </Badge>
      <div className="flex gap-1">
        {mentorSlug && (
          <Button
            size="sm"
            variant="ghost"
            className="h-8 gap-1 text-xs"
            disabled={loading !== null || confirming === "reschedule"}
            onClick={() => setConfirming("reschedule")}
          >
            <ArrowsClockwise size={14} />
            Reschedule
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="h-8 gap-1 text-xs text-destructive hover:text-destructive"
          disabled={loading !== null || confirming === "cancel"}
          onClick={() => setConfirming("cancel")}
        >
          <X size={14} />
          Cancel
        </Button>
      </div>
      </div>
    </div>

      {confirming && (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-sm font-medium">
            {confirming === "reschedule" ? "Pick a different time?" : "Cancel this request?"}
          </p>
          <p className="text-sm text-muted-foreground">
            {confirming === "reschedule"
              ? `This cancels your request to ${partner.name}, and they're told. Then you pick a new time.`
              : `${partner.name} is told it's cancelled.`}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={loading !== null}
              onClick={confirming === "reschedule" ? handleReschedule : handleCancel}
            >
              {loading
                ? "Cancelling…"
                : confirming === "reschedule"
                  ? "Cancel and pick a new time"
                  : "Cancel request"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={loading !== null}
              onClick={() => {
                setConfirming(null);
                setError(null);
              }}
            >
              Keep request
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
