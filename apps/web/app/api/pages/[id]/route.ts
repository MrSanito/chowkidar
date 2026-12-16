import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";

const updatePageSchema = z.object({
  note: z.string().trim().max(500).nullable().optional(),
  archived: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const page = await prisma.page.findFirst({
    where: { id, userId: session.userId },
    include: {
      posts: {
        where: { deletedAt: null },
        orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
        include: { channels: true },
      },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const posts = page.posts.map((p) => {
    const media = parseMedia(p.media);
    return {
      id: p.id,
      caption: p.caption,
      album: p.album,
      takenOn: getDbDateKey(p.takenOn),
      status: p.status,
      scheduledAt: p.scheduledAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      photoCount: media.length,
      media,
      channels: p.channels.map((ch) => ({
        channel: ch.channel,
        status: ch.status,
        externalId: ch.externalId,
        error: ch.error,
        postedAt: ch.postedAt?.toISOString() ?? null,
      })),
    };
  });

  const totalPhotos = posts.reduce((sum, p) => sum + p.photoCount, 0);

  return NextResponse.json({
    page: {
      id: page.id,
      fbPageId: page.fbPageId,
      name: page.name,
      igUserId: page.igUserId,
      igUsername: page.igUsername,
      avatarUrl: page.avatarUrl,
      note: page.note,
      archived: page.archived,
      status: page.status,
      lastSyncedAt: page.lastSyncedAt.toISOString(),
      totalPosts: posts.length,
      totalPhotos,
      posts,
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const existing = await prisma.page.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const json = await req.json().catch(() => null);
  const parsed = updatePageSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid page update" }, { status: 400 });
  }

  const updated = await prisma.page.update({
    where: { id },
    data: {
      ...(parsed.data.note !== undefined ? { note: parsed.data.note || null } : {}),
      ...(parsed.data.archived !== undefined ? { archived: parsed.data.archived } : {}),
    },
    select: {
      id: true,
      name: true,
      note: true,
      archived: true,
      status: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: "page",
      pageId: id,
      message:
        parsed.data.archived === true
          ? `Archived ${updated.name}`
          : parsed.data.archived === false
            ? `Unarchived ${updated.name}`
            : `Updated note for ${updated.name}`,
    },
  });

  return NextResponse.json({ page: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const page = await prisma.page.findFirst({
    where: { id, userId: session.userId },
  });
  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  await prisma.page.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: "settings",
      message: `Disconnected Facebook Page ${page.name}`,
    },
  });

  return NextResponse.json({ ok: true });
}
