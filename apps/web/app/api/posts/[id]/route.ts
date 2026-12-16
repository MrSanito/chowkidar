import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";

const updatePostSchema = z.object({
  caption: z.string().max(2200).optional(),
  album: z.string().trim().max(120).optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  cancelSchedule: z.boolean().optional(),
  restore: z.boolean().optional(),
  coverMediaId: z.string().optional(),
  removeMediaId: z.string().optional(),
  addMedia: z
    .array(
      z.object({
        id: z.string().optional(),
        type: z.enum(["image", "video"]).default("image"),
        url: z.string().min(1),
        thumbUrl: z.string().min(1),
        width: z.number().int().positive().default(1200),
        height: z.number().int().positive().default(900),
        sizeBytes: z.number().int().nonnegative().default(0),
        hash: z.string().min(1),
      })
    )
    .optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const post = await prisma.post.findFirst({
    where: { id, userId: session.userId, deletedAt: null },
    include: {
      page: { select: { id: true, name: true, fbPageId: true, igUsername: true } },
      channels: {
        include: {
          page: { select: { id: true, name: true, fbPageId: true, igUsername: true } },
        },
      },
      activityLogs: {
        orderBy: { createdAt: "desc" },
        take: 25,
      },
    },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({
    post: {
      id: post.id,
      pageId: post.pageId,
      page: post.page,
      caption: post.caption,
      album: post.album,
      location: post.location,
      peopleTags: post.peopleTags,
      takenOn: getDbDateKey(post.takenOn),
      status: post.status,
      scheduledAt: post.scheduledAt?.toISOString() ?? null,
      createdAt: post.createdAt.toISOString(),
      media: parseMedia(post.media),
      channels: post.channels.map((ch) => ({
        id: ch.id,
        channel: ch.channel,
        status: ch.status,
        externalId: ch.externalId,
        error: ch.error,
        postedAt: ch.postedAt?.toISOString() ?? null,
        page: ch.page,
      })),
      timeline: post.activityLogs.map((log) => ({
        id: log.id,
        type: log.type,
        message: log.message,
        createdAt: log.createdAt.toISOString(),
      })),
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

  const existing = await prisma.post.findFirst({
    where: { id, userId: session.userId },
    include: { page: { select: { name: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const json = await req.json().catch(() => null);
  const parsed = updatePostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};
  if (data.caption !== undefined) updateData.caption = data.caption;
  if (data.album !== undefined) updateData.album = data.album;
  if (data.restore) updateData.deletedAt = null;
  if (data.cancelSchedule) {
    updateData.scheduledAt = null;
    updateData.status = "ready";
  } else if (data.scheduledAt !== undefined) {
    updateData.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    updateData.status = data.scheduledAt ? "scheduled" : "ready";
  }

  let media = parseMedia(existing.media);
  let mediaChanged = false;

  if (data.coverMediaId) {
    media = media.map((m) => ({ ...m, isCover: m.id === data.coverMediaId }));
    mediaChanged = true;
  }
  if (data.removeMediaId) {
    media = media.filter((m) => m.id !== data.removeMediaId);
    mediaChanged = true;
  }
  if (data.addMedia && data.addMedia.length > 0) {
    media = [
      ...media,
      ...data.addMedia.map((m, idx) => ({
        id: m.id || `m-${Date.now()}-${idx}`,
        type: m.type,
        url: m.url,
        thumbUrl: m.thumbUrl,
        width: m.width,
        height: m.height,
        sizeBytes: m.sizeBytes,
        hash: m.hash,
        isCover: media.length === 0 && idx === 0,
      })),
    ];
    mediaChanged = true;
  }
  if (mediaChanged) {
    updateData.media = media;
  }

  const post = await prisma.post.update({
    where: { id },
    data: updateData,
  });

  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: data.restore
        ? "restore"
        : data.cancelSchedule || data.scheduledAt
          ? "schedule"
          : "edit",
      postId: id,
      pageId: existing.pageId,
      message: data.restore
        ? `Restored batch for ${existing.page.name}`
        : data.cancelSchedule
          ? `Cancelled schedule for ${existing.page.name}`
          : data.scheduledAt
            ? `Scheduled batch for ${existing.page.name}`
            : data.removeMediaId
              ? `Removed a photo from ${existing.page.name} batch`
              : data.coverMediaId
                ? `Updated cover photo for ${existing.page.name}`
                : `Updated caption for ${existing.page.name}`,
    },
  });

  return NextResponse.json({ post: { ...post, media: parseMedia(post.media) } });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const existing = await prisma.post.findFirst({
    where: { id, userId: session.userId, deletedAt: null },
    include: { page: { select: { name: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  await prisma.post.update({ where: { id }, data: { deletedAt: new Date() } });
  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: "delete",
      postId: id,
      pageId: existing.pageId,
      message: `Deleted batch for ${existing.page.name}`,
    },
  });

  return NextResponse.json({ ok: true, id });
}
