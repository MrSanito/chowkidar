import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { decryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { parseMedia } from "@/lib/media";
import { getMetaPublisher } from "@/lib/meta/publisher";

export const runtime = "nodejs";

const bodySchema = z.object({
  channel: z.enum(["facebook", "instagram", "story"]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
  }

  const post = await prisma.post.findFirst({
    where: { id, userId: session.userId, deletedAt: null },
    include: { page: true, channels: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const media = parseMedia(post.media);
  const publisher = getMetaPublisher();
  const pageToken =
    process.env.ENABLE_GRAPH_PUBLISH === "true"
      ? decryptToken(post.page.pageTokenEnc)
      : undefined;

  const result = await publisher.publish({
    channel: parsed.data.channel,
    caption: post.caption,
    photoUrls: media.map((m) => m.url),
    fbPageId: post.page.fbPageId,
    pageAccessToken: pageToken,
    igUserId: post.page.igUserId ?? undefined,
  });

  await prisma.postChannel.upsert({
    where: { postId_channel: { postId: post.id, channel: parsed.data.channel } },
    update: {
      pageId: post.pageId,
      status: result.ok ? "posted" : "failed",
      externalId: result.externalId ?? null,
      error: result.error ?? null,
      postedAt: result.ok ? new Date() : null,
    },
    create: {
      postId: post.id,
      pageId: post.pageId,
      channel: parsed.data.channel,
      status: result.ok ? "posted" : "failed",
      externalId: result.externalId ?? null,
      error: result.error ?? null,
      postedAt: result.ok ? new Date() : null,
    },
  });

  const allChannels = await prisma.postChannel.findMany({ where: { postId: post.id } });
  const active = allChannels.filter((c) => c.status !== "off");
  const postedCount = active.filter((c) => c.status === "posted").length;
  const failedCount = active.filter((c) => c.status === "failed").length;
  const nextStatus =
    active.length === 0
      ? "ready"
      : postedCount === active.length
        ? "posted"
        : postedCount > 0
          ? "partial"
          : failedCount > 0
            ? "failed"
            : "ready";

  await prisma.post.update({ where: { id: post.id }, data: { status: nextStatus } });

  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: "post",
      postId: post.id,
      pageId: post.pageId,
      message: result.ok
        ? `Shared ${post.page.name} to ${parsed.data.channel} (${publisher.mode})`
        : `Failed sharing ${post.page.name} to ${parsed.data.channel}`,
    },
  });

  return NextResponse.json({ result, status: nextStatus, mode: publisher.mode });
}
