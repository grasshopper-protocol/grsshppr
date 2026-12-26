"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { X, UserCircle, CalendarDots } from "@phosphor-icons/react";
import type { ProfilePart } from "@/lib/mentor-order";

const DISMISS_KEY = "grasshopper:profile-nudge-dismissed";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * A mentor whose profile is incomplete is listed last on Explore (ADR-0029).
 * They're told why and how to fix it, and can't dismiss it while it's true.
 */
export function MentorProfileNudge({ missing }: { missing: ProfilePart[] }) {
  if (missing.length === 0) return null;

  // Profile fields first; availability has its own page
  const onlyAvailability = missing.every((part) => part === "availability");
  const list = new Intl.ListFormat("en", { type: "conjunction" }).format(missing);
  return (
    <Nudge
      icon={onlyAvailability ? <CalendarDots size={20} /> : <UserCircle size={20} />}
      title="You're listed last on Explore"
      body={`Complete your profile to move up. Still missing: ${list}.`}
      action={
        onlyAvailability
          ? { href: "/settings/availability", label: "Set your availability" }
          : { href: "/profile", label: "Complete profile" }
      }
    />
  );
}

export function MenteeProfileNudge({ hasBio }: { hasBio: boolean }) {
  // Hidden on the server and during hydration (no flash), then read from storage.
  const dismissed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(DISMISS_KEY) === "true",
    () => true,
  );

  if (dismissed || hasBio) return null;

  return (
    <Nudge
      icon={<UserCircle size={20} />}
      title="Your profile is incomplete"
      body="Add a bio so mentors know what you're looking for."
      action={{ href: "/profile", label: "Complete profile" }}
      onDismiss={() => {
        localStorage.setItem(DISMISS_KEY, "true");
        listeners.forEach((fn) => fn());
      }}
    />
  );
}

function Nudge({
  icon,
  title,
  body,
  action,
  onDismiss,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action: { href: string; label: string };
  onDismiss?: () => void;
}) {
  return (
    <div className="relative mt-6 flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-4">
      <div className="mt-0.5 shrink-0 text-muted-foreground">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
        <Link
          href={action.href}
          className="mt-2 inline-flex items-center text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          {action.label} →
        </Link>
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-foreground"
          aria-label="Dismiss"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
