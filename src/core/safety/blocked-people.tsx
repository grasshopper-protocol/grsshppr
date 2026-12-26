"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Blocked = { userId: string; name: string };

/** Settings → Blocked people, with Unblock (#231, RFC-0018 §2). */
export function BlockedPeople() {
  const [blocked, setBlocked] = useState<Blocked[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/blocks")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setBlocked(data.blocked))
      .catch(() => setError("Couldn't load the people you've blocked."));
  }, []);

  async function unblock(person: Blocked) {
    setError(null);
    const res = await fetch(`/api/blocks/${encodeURIComponent(person.userId)}`, { method: "DELETE" });
    if (!res.ok) {
      setError(`Couldn't unblock ${person.name}. Try again.`);
      return;
    }
    setBlocked((list) => list?.filter((p) => p.userId !== person.userId) ?? null);
  }

  return (
    <div className="mt-10 border-t pt-6">
      <h2 className="text-lg font-semibold tracking-tight">Blocked people</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        You and the people you block can&apos;t see each other&apos;s profiles or book each other. Unblocking
        doesn&apos;t bring back cancelled sessions.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {blocked && blocked.length === 0 && <p className="mt-3 text-sm text-muted-foreground">You haven&apos;t blocked anyone.</p>}
      {blocked && blocked.length > 0 && (
        <ul className="mt-3 space-y-2">
          {blocked.map((p) => (
            <li key={p.userId} className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm">
              <span>{p.name}</span>
              <Button size="sm" variant="outline" onClick={() => unblock(p)} aria-label={`Unblock ${p.name}`}>
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
