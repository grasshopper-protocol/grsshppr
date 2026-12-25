import { NextRequest, NextResponse, after } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { safeJson, rateLimit } from "@/lib/api-utils";
import { blockUser, listBlocked } from "@/core/safety/queries";
import { runCancellationEffects } from "@/core/safety/effects";

// The people you've blocked, for Settings (#231, RFC-0018 §2)
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ blocked: await listBlocked(session.user.id) });
}

// Block someone: silent, both ways; cancels what's upcoming between you
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: body, error } = await safeJson(request);
  if (error) return error;
  const parsed = z.object({ userId: z.string().min(1) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const result = await blockUser(session.user.id, parsed.data.userId);
  if (!result.ok) {
    return NextResponse.json({ error: "You can't block this person." }, { status: result.reason === "self" ? 400 : 404 });
  }

  after(() => runCancellationEffects(result.cancelled, session.user.id));
  return NextResponse.json({ ok: true, cancelled: result.cancelled.length });
}
