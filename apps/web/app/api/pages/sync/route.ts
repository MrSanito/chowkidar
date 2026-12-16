import { NextResponse } from "next/server";
import { decryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { syncUserPages } from "@/features/auth/lib/sync-pages";

export const runtime = "nodejs";

export async function POST() {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, longLivedUserTokenEnc: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  try {
    const token = decryptToken(user.longLivedUserTokenEnc);
    const count = await syncUserPages(user.id, token);
    return NextResponse.json({ ok: true, count });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Page sync failed. Reconnect Facebook." },
      { status: 500 }
    );
  }
}
