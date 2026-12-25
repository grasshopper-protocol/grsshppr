import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { unblockUser } from "@/core/safety/queries";

// Unblock (#231, RFC-0018 §2). Sessions cancelled by the block stay cancelled.
export async function DELETE(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId } = await params;
  await unblockUser(session.user.id, userId);
  return NextResponse.json({ ok: true });
}
