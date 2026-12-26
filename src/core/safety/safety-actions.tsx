"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from "@/lib/safety";

/**
 * "Report" and "Block" for one person, on their profile or a shared session
 * (#231, RFC-0018). Both open inline, below the links, rather than in a modal.
 * After a block the person's page is gone for you, so `afterBlockHref` says
 * where to go (Explore from a profile; the same page from a session).
 */
export function SafetyActions({
  userId,
  name,
  sessionId,
  afterBlockHref,
}: {
  userId: string;
  name: string;
  sessionId?: string;
  afterBlockHref?: string;
}) {
  const router = useRouter();
  const formId = useId();
  const [open, setOpen] = useState<"report" | "block" | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<"report" | "block" | null>(null);

  function toggle(panel: "report" | "block") {
    setOpen(open === panel ? null : panel);
    setError(null);
  }

  function leave() {
    if (afterBlockHref) router.push(afterBlockHref);
    else router.refresh();
  }

  async function sendReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Pick what happened.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportedId: userId, sessionId, reason, details: details.trim() || undefined, alsoBlock }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(typeof data.error === "string" ? data.error : "Couldn't send your report. Try again.");
      return;
    }
    setSent("report");
    setOpen(null);
  }

  async function block() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    setBusy(false);
    if (!res.ok) {
      setError("Couldn't block. Try again.");
      return;
    }
    setSent("block");
    setOpen(null);
    leave();
  }

  if (sent === "report") {
    return (
      <div role="status" className="space-y-2 rounded-md border border-border bg-card p-3 text-sm">
        <p className="font-medium">Thanks. We read every report.</p>
        <p className="text-muted-foreground">
          If you&apos;re in danger now, contact your local emergency services.
        </p>
        {alsoBlock && (
          <Button size="sm" variant="outline" onClick={leave}>
            Continue
          </Button>
        )}
      </div>
    );
  }
  if (sent === "block") return <p role="status" className="text-sm text-muted-foreground">{name} is blocked.</p>;

  return (
    <div className="space-y-3">
      <div className="flex gap-4 text-sm">
        <button
          type="button"
          onClick={() => toggle("report")}
          aria-expanded={open === "report"}
          aria-controls={`${formId}-report`}
          className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Report
        </button>
        <button
          type="button"
          onClick={() => toggle("block")}
          aria-expanded={open === "block"}
          aria-controls={`${formId}-block`}
          className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Block
        </button>
      </div>

      {open === "report" && (
        <form id={`${formId}-report`} onSubmit={sendReport} noValidate className="space-y-3 rounded-md border border-border bg-card p-3">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">What happened?</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`${formId}-reason`}
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                />
                {r.label}
              </label>
            ))}
          </fieldset>
          <div className="space-y-1">
            <Label htmlFor={`${formId}-details`}>Tell us more (optional)</Label>
            <Textarea
              id={`${formId}-details`}
              value={details}
              maxLength={REPORT_DETAILS_MAX}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
            Also block {name}
          </label>
          <p className="text-xs text-muted-foreground">{name} isn&apos;t told about your report.</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? "Sending…" : "Send report"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {open === "block" && (
        <div id={`${formId}-block`} className="space-y-2 rounded-md border border-border bg-card p-3">
          <p className="text-sm font-medium">Block {name}?</p>
          <p className="text-sm text-muted-foreground">
            You won&apos;t see each other&apos;s profiles, and neither of you can book the other. Requests between
            you are cancelled. They aren&apos;t told you blocked them.
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" onClick={block} disabled={busy}>
              {busy ? "Blocking…" : `Block ${name}`}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
