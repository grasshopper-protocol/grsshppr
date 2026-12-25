import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isHidden } from "@/core/safety/queries";

/**
 * Tells a paused person why their profile is gone and booking is off
 * (RFC-0018 §3). The Terms promise to say why; the operator emails the detail.
 */
export async function PausedBanner() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !(await isHidden(session.user.id))) return null;

  return (
    <div role="status" className="mb-6 rounded-lg border border-warning/40 bg-warning-subtle p-4 text-sm text-warning-text">
      <span className="font-medium">Your account is paused while we look into a report.</span>{" "}
      Your profile is hidden and you can&apos;t book or be booked for now. We&apos;ll email you.
    </div>
  );
}
