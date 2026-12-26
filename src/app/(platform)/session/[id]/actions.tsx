"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { connectGoogleHref } from "@/lib/calendar/return-path";
import { CalendarCheck, CalendarPlus, ArrowClockwise, ArrowsClockwise, GoogleLogo } from "@phosphor-icons/react";

export function SessionActions({
  sessionId,
  status,
  isMentor,
  mentorSlug,
  partnerName,
  cancelReason,
  hasEnded,
  inGoogleCalendar = false,
  canConnectCalendar = false,
}: {
  sessionId: string;
  status: string;
  isMentor: boolean;
  mentorSlug?: string;
  partnerName: string;
  cancelReason?: string | null;
  hasEnded: boolean;
  inGoogleCalendar?: boolean;
  canConnectCalendar?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  // Rescheduling cancels first (until RFC-0007), so it asks first, like Cancel (#209)
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const reasonId = useId();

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
    setRescheduleError(null);
    const res = await fetch(`/api/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", cancelReason: "Rescheduled" }),
    }).catch(() => null);
    // Only leave for the booking page once the old time is really cancelled
    if (!res?.ok) {
      setRescheduleError("Couldn't cancel the current time. Your session is unchanged; please try again.");
      setLoading(false);
      return;
    }
    if (mentorSlug) {
      router.push(`/mentor/${mentorSlug}`);
    } else {
      router.refresh();
    }
    setLoading(false);
  }

  return (
    <div className="space-y-3">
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
          {/* One primary action per state (#283); Reschedule and Cancel stay quiet */}
          {((status === "requested" && isMentor) || (status === "confirmed" && isMentor && hasEnded)) && (
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
          )}
          {/* Ghost buttons carry their own padding; -ml lines their labels up with the links above */}
          <div className="-ml-2.5 flex flex-wrap items-center gap-1">
            {status === "confirmed" && mentorSlug && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowCancelForm(false);
                  setShowRescheduleForm(true);
                }}
                disabled={loading || showRescheduleForm}
              >
                <ArrowsClockwise size={14} className="mr-1" />
                Reschedule
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowRescheduleForm(false);
                setShowCancelForm(true);
              }}
              disabled={loading || showCancelForm}
            >
              Cancel
            </Button>
          </div>

          {showRescheduleForm && (
            <div className="space-y-2 rounded-md border border-border bg-card p-3">
              <p className="text-sm font-medium">Reschedule this session?</p>
              <p className="text-sm text-muted-foreground">
                This cancels the current time. {partnerName} is told, and it&apos;s removed from any synced
                calendars. Then you pick a new time.
              </p>
              {rescheduleError && (
                <p role="alert" className="text-sm text-destructive">
                  {rescheduleError}
                </p>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="destructive" onClick={handleReschedule} disabled={loading}>
                  {loading ? "Cancelling…" : "Cancel and pick a new time"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowRescheduleForm(false)}>
                  Keep session
                </Button>
              </div>
            </div>
          )}

          {showCancelForm && (
            <div className="space-y-2 rounded-md border border-border bg-card p-3">
              <p className="text-sm font-medium">Cancel this session?</p>
              <Label htmlFor={reasonId} className="text-sm font-normal">
                Reason <span className="text-muted-foreground">(optional, {partnerName} will see it)</span>
              </Label>
              <input
                id={reasonId}
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Up to 200 characters"
                maxLength={200}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
