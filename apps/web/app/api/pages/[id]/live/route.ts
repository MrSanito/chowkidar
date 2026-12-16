import { NextRequest, NextResponse } from "next/server";
import { decryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import { fetchLivePageBundle } from "@mpp/meta";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
        take: 50,
        include: { channels: true },
      },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  let pageToken: string;
  try {
    pageToken = decryptToken(page.pageTokenEnc);
  } catch {
    return NextResponse.json(
      { error: "Unable to decrypt Page token. Reconnect Facebook." },
      { status: 500 }
    );
  }

  // Fetch live from Meta Graph API — NOT saved to Postgres
  const live = await fetchLivePageBundle(page.fbPageId, pageToken);

  const localHistory = page.posts.map((p) => {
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
      thumbs: media.slice(0, 3).map((m) => m.thumbUrl),
      channels: p.channels.map((c) => ({
        channel: c.channel,
        status: c.status,
        error: c.error,
        externalId: c.externalId,
      })),
    };
  });

  const totalReactions = live.publishedPosts.reduce((s, p) => s + p.reactions, 0);
  const totalComments = live.publishedPosts.reduce((s, p) => s + p.comments, 0);
  const totalShares = live.publishedPosts.reduce((s, p) => s + p.shares, 0);
  const totalEngagement = totalReactions + totalComments + totalShares;
  const postCount = live.publishedPosts.length;

  return NextResponse.json({
    page: {
      id: page.id,
      fbPageId: page.fbPageId,
      name: live.info?.name ?? page.name,
      category: live.info?.category ?? null,
      link: live.info?.link ?? `https://facebook.com/${page.fbPageId}`,
      avatarUrl: page.avatarUrl ?? live.info?.avatarUrl ?? null,
      igUsername: page.igUsername,
      status: page.status,
    },
    metrics: {
      followersCount: live.info?.followersCount ?? null,
      fanCount: live.info?.fanCount ?? null,
      fetchedPostsCount: postCount,
      scheduledFbCount: live.scheduledPosts.length,
      totalReactions,
      totalComments,
      totalShares,
      totalEngagement,
      avgEngagementPerPost: postCount > 0 ? Math.round((totalEngagement / postCount) * 10) / 10 : 0,
      localBatches: localHistory.length,
      localPhotos: localHistory.reduce((s, h) => s + h.photoCount, 0),
      localScheduledCount: localHistory.filter((h) => h.status === "scheduled").length,
    },
    insightMetrics: live.insightMetrics,
    publishedPosts: live.publishedPosts,
    scheduledPosts: live.scheduledPosts,
    localHistory,
    warnings: live.warnings,
    fetchedAt: new Date().toISOString(),
  });
}
