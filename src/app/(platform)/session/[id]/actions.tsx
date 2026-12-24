"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { connectGoogleHref } from "@/lib/calendar/return-path";
import { CalendarCheck, CalendarPlus, ArrowClockwise, ArrowsClockwise, GoogleLogo } from "@phosphor-icons/react";

export function SessionActions({
  sessionId,
  status,
  isMentor,
  mentorSlug,
  cancelReason,
  hasEnded,
  inGoogleCalendar = false,
  canConnectCalendar = false,
}: {
  sessionId: string;
  status: string;
  isMentor: boolean;
  mentorSlug?: string;
  cancelReason?: string | null;
  hasEnded: boolean;
  inGoogleCalendar?: boolean;
  canConnectCalendar?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [reason, setReason] = useState("");

  async function updateStatus(newStatus: string, extras?: Record<string, string>) {
    setLoading(true);
    await fetch(`/api/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus, ...extras }),
    });
    router.refresh();
    setLoading(false);
  }

  async function handleCancel() {
    await updateStatus("cancelled", reason ? { cancelReason: reason } : undefined);
    setShowCancelForm(false);
  }

  async function handleReschedule() {
    setLoading(true);
    await fetch(`/api/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", cancelReason: "Rescheduled" }),
    });
    // Redirect to mentor profile to pick a new time
    if (mentorSlug) {
      router.push(`/mentor/${mentorSlug}`);
    } else {
      router.refresh();
    }
    setLoading(false);
  }

  return (
    <div className="mt-6 space-y-3">
      {(status === "confirmed" || status === "completed") && inGoogleCalendar && (
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarCheck size={16} />
          In your Google Calendar
        </p>
      )}

      {(status === "confirmed" || status === "completed") && !inGoogleCalendar && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {canConnectCalendar && status === "confirmed" && (
            <a
              href={connectGoogleHref(`/session/${sessionId}`)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline underline-offset-4"
            >
              <GoogleLogo size={16} />
              Add to Google Calendar
            </a>
          )}
          <a
            href={`/api/sessions/${sessionId}/ical`}
            download
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <CalendarPlus size={16} />
            {canConnectCalendar && status === "confirmed" ? "Download calendar file" : "Add to calendar"}
          </a>
        </div>
      )}

      {status === "completed" && !isMentor && mentorSlug && (
        <Link
          href={`/mentor/${mentorSlug}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline underline-offset-4"
        >
          <ArrowClockwise size={16} />
          Book again
        </Link>
      )}

      {status === "cancelled" && cancelReason && (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium">Cancellation reason:</span> {cancelReason}
        </p>
      )}

      {(status === "requested" || status === "confirmed") && (
        <div className="space-y-2">
          <div className="flex gap-2">
            {status === "requested" && isMentor && (
              <Button onClick={() => updateStatus("confirmed")} disabled={loading}>
                Confirm session
              </Button>
            )}
            {/* Completing opens feedback, so it's only offered once the session has ended */}
            {status === "confirmed" && isMentor && hasEnded && (
              <Button onClick={() => updateStatus("completed")} disabled={loading}>
                Mark completed
              </Button>
            )}
            {status === "confirmed" && mentorSlug && (
              <Button variant="outline" onClick={handleReschedule} disabled={loading}>
                <ArrowsClockwise size={14} className="mr-1" />
                Reschedule
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setShowCancelForm(true)}
              disabled={loading || showCancelForm}
            >
              Cancel
            </Button>
          </div>

          {showCancelForm && (
            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-sm font-medium">Cancel this session?</p>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (optional, max 200 chars)"
                maxLength={200}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <div className="flex gap-2">
                <Button size="sm" variant="destructive" onClick={handleCancel} disabled={loading}>
                  {loading ? "Cancelling…" : "Confirm cancel"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowCancelForm(false)}>
                  Keep session
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
