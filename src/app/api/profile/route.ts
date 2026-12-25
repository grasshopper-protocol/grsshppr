import { NextRequest, NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { upsertProfile, getProfileByUserId, deleteProfile } from "@/core/profiles/queries";
import { applyMentorVideoLink } from "@/core/booking/queries";
import { db } from "@/lib/db";
import { parseVideoUrl, VIDEO_URL_MAX_LENGTH } from "@/lib/video-link";
import { enqueueSessionSync } from "@/modules/calendar/sync-queries";
import { drainCalendar } from "@/modules/calendar/drain";
import { disconnectGoogle } from "@/modules/calendar/connection-queries";
import { getCleanupConfig } from "@/modules/calendar/runtime";
import { z } from "zod";
import { safeJson } from "@/lib/api-utils";

const profileSchema = z.object({
  role: z.enum(["mentor", "mentee"]),
  headline: z.string().max(100).optional(),
  bio: z.string().max(500).optional(),
  expertise: z.array(z.string().max(50)).max(10).optional(),
  links: z.array(z.string().url().max(200)).max(5).optional(),
  experienceYears: z.number().int().min(0).max(50).optional(),
  available: z.boolean().optional(),
  // A mentor's own meeting link; "" or null clears it (ADR-0026).
  videoUrl: z.string().max(VIDEO_URL_MAX_LENGTH).nullable().optional(),
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const profile = await getProfileByUserId(session.user.id);
  return NextResponse.json({ profile });
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: body, error } = await safeJson(request);
  if (error) return error;

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { videoUrl: rawVideoUrl, ...fields } = parsed.data;
  // Only mentors have a video link; it's ignored for mentees.
  let videoUrl: string | null | undefined;
  if (fields.role === "mentor" && rawVideoUrl !== undefined) {
    const link = parseVideoUrl(rawVideoUrl);
    if (!link.ok) return NextResponse.json({ error: link.error, field: "videoUrl" }, { status: 400 });
    videoUrl = link.value;
  }

  const before = await getProfileByUserId(session.user.id);
  const profile = await upsertProfile(session.user.id, {
    ...fields,
    ...(videoUrl !== undefined ? { videoUrl } : {}),
  });

  // A new or changed link goes onto upcoming sessions that have none, or that
  // carry the old one, and their calendar events are updated (ADR-0026).
  // Clearing the link only affects future confirmations.
  if (videoUrl && videoUrl !== (before?.videoUrl ?? null)) {
    const changedIds = await db.transaction(async (tx) => {
      const changed = await applyMentorVideoLink(tx, session.user.id, { previous: before?.videoUrl ?? null, next: videoUrl });
      for (const s of changed) await enqueueSessionSync(tx, s);
      return changed.map((s) => s.id);
    });
    after(async () => {
      for (const sessionId of changedIds) await drainCalendar({ sessionId });
    });
  }

  return NextResponse.json({ profile });
}

export async function DELETE(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: body, error } = await safeJson(request);
  if (error) return error;

  const parsed = z.object({ confirmName: z.string() }).safeParse(body);
  if (!parsed.success || parsed.data.confirmName !== session.user.name) {
    return NextResponse.json({ error: "Name doesn't match" }, { status: 400 });
  }

  // Revoke the Google Calendar grant before the account goes (ADR-0014 §7)
  await disconnectGoogle(session.user.id, getCleanupConfig());
  // Cancelled sessions leave the partner's Google Calendar too (RFC-0012)
  const cancelledIds: string[] = [];
  await deleteProfile(session.user.id, {
    onSessionsCancelled: async (tx, cancelled) => {
      for (const s of cancelled) await enqueueSessionSync(tx, s);
      cancelledIds.push(...cancelled.map((s) => s.id));
    },
  });
  after(async () => {
    for (const sessionId of cancelledIds) await drainCalendar({ sessionId });
  });
  return NextResponse.json({ ok: true });
}
