import { NextResponse } from "next/server";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";

export const runtime = "nodejs";

export async function GET() {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      metaUserId: true,
      tokenStatus: true,
      lastLoginAt: true,
      pages: {
        orderBy: { name: "asc" },
        select: {
          id: true,
          fbPageId: true,
          name: true,
          igUserId: true,
          igUsername: true,
          avatarUrl: true,
          status: true,
          lastSyncedAt: true,
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ user });
}
