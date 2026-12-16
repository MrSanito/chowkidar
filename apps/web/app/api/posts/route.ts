import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { decryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey, getKolkataDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";
import { getMetaPublisher } from "@/lib/meta/publisher";

export const runtime = "nodejs";

const mediaInputSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["image", "video"]).default("image"),
  url: z.string().min(1),
  thumbUrl: z.string().min(1),
  width: z.number().int().positive().default(1200),
  height: z.number().int().positive().default(900),
  sizeBytes: z.number().int().nonnegative().default(0),
  hash: z.string().min(1),
  altText: z.string().max(500).optional(),
});

const createPostSchema = z.object({
  pageId: z.string().min(1, "Facebook Page select karo"),
  caption: z.string().max(2200, "Caption max 2,200 characters ho sakta hai").default(""),
  album: z.string().trim().max(120).default(""),
  location: z.string().trim().max(120).optional().nullable(),
  peopleTags: z.array(z.string().trim().max(80)).max(20).optional().default([]),
  takenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  shareFacebook: z.boolean().default(true),
  shareInstagram: z.boolean().default(false),
  shareStory: z.boolean().default(false),
  saveOnly: z.boolean().default(false),
  scheduledAt: z.string().datetime().optional().nullable(),
  media: z.array(mediaInputSchema).default([]),
});

export async function GET(req: NextRequest) {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const pageId = req.nextUrl.searchParams.get("pageId") || undefined;
  const dateKey = req.nextUrl.searchParams.get("date") || undefined;

  const posts = await prisma.post.findMany({
    where: {
      userId: session.userId,
      deletedAt: null,
      ...(pageId ? { pageId } : {}),
      ...(dateKey ? { takenOn: new Date(`${dateKey}T00:00:00.000Z`) } : {}),
    },
    orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
    include: {
      page: { select: { id: true, name: true, fbPageId: true, igUsername: true } },
      channels: true,
    },
    take: 100,
  });

  return NextResponse.json({
    posts: posts.map((p) => {
      const media = parseMedia(p.media);
      return {
        id: p.id,
        pageId: p.pageId,
        pageName: p.page.name,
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
    }),
  });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const json = await req.json().catch(() => null);
  const parsed = createPostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid post payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const page = await prisma.page.findFirst({
    where: { id: data.pageId, userId: session.userId },
  });
  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const normalizedMedia = data.media.map((m, idx) => ({
    id: m.id || `m-${Date.now()}-${idx}`,
    type: m.type,
    url: m.url,
    thumbUrl: m.thumbUrl,
    width: m.width,
    height: m.height,
    sizeBytes: m.sizeBytes,
    hash: m.hash,
    altText: m.altText ?? null,
    isCover: idx === 0,
  }));

  const takenKey = data.takenOn ?? getKolkataDateKey(new Date());
  const scheduledDate = data.scheduledAt ? new Date(data.scheduledAt) : null;
  const initialStatus = data.saveOnly
    ? "ready"
    : scheduledDate
      ? "scheduled"
      : "posting";

  const fbOn = !data.saveOnly && data.shareFacebook;
  const igOn = !data.saveOnly && data.shareInstagram;
  const storyOn = !data.saveOnly && data.shareStory;

  const post = await prisma.post.create({
    data: {
      userId: session.userId,
      pageId: page.id,
      caption: data.caption,
      album: data.album || `${page.name} Shoot`,
      location: data.location || null,
      peopleTags: data.peopleTags,
      media: normalizedMedia,
      takenOn: new Date(`${takenKey}T00:00:00.000Z`),
      status: initialStatus,
      scheduledAt: scheduledDate,
      channels: {
        create: [
          {
            pageId: page.id,
            channel: "facebook",
            status: fbOn ? "pending" : "off",
          },
          {
            pageId: page.id,
            channel: "instagram",
            status: igOn ? "pending" : "off",
          },
          {
            pageId: page.id,
            channel: "story",
            status: storyOn ? "pending" : "off",
          },
        ],
      },
    },
    include: { channels: true },
  });

  await prisma.activityLog.create({
    data: {
      userId: session.userId,
      type: scheduledDate ? "schedule" : "upload",
      postId: post.id,
      pageId: page.id,
      message: `${normalizedMedia.length} photos uploaded for ${page.name}`,
    },
  });

  const isGraphEnabled = process.env.ENABLE_GRAPH_PUBLISH === "true";

  // Validate Facebook native schedule window (10 min to 30 days) when Graph publishing is active
  if (!data.saveOnly && scheduledDate && isGraphEnabled) {
    const diffMs = scheduledDate.getTime() - Date.now();
    const tenMinMs = 10 * 60 * 1000;
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    if (diffMs < tenMinMs || diffMs > thirtyDaysMs) {
      return NextResponse.json(
        { error: "Facebook scheduling time 10 minutes se 30 days ke beech hona chahiye." },
        { status: 400 }
      );
    }
  }

  const shouldRunPublisher = !data.saveOnly && (!scheduledDate || isGraphEnabled);

  if (shouldRunPublisher) {
    const publisher = getMetaPublisher();
    const pageToken = isGraphEnabled ? decryptToken(page.pageTokenEnc) : undefined;

    const activeChannels = (["facebook", "instagram", "story"] as const).filter((ch) =>
      ch === "facebook" ? fbOn : ch === "instagram" ? igOn : storyOn
    );

    const results = await Promise.all(
      activeChannels.map(async (channel) => {
        const res = await publisher.publish({
          channel,
          caption: data.caption,
          photoUrls: normalizedMedia.map((m) => m.url),
          fbPageId: page.fbPageId,
          pageAccessToken: pageToken,
          igUserId: page.igUserId ?? undefined,
          scheduledAt: scheduledDate,
        });

        await prisma.postChannel.update({
          where: { postId_channel: { postId: post.id, channel } },
          data: {
            status: res.ok ? (scheduledDate ? "pending" : "posted") : "failed",
            externalId: res.externalId ?? null,
            error: res.error ?? null,
            postedAt: res.ok && !scheduledDate ? new Date() : null,
          },
        });

        return res;
      })
    );

    const okCount = results.filter((r) => r.ok).length;
    const finalStatus =
      results.length === 0
        ? "ready"
        : scheduledDate
          ? okCount === results.length
            ? "scheduled"
            : okCount > 0
              ? "partial"
              : "failed"
          : okCount === results.length
            ? "posted"
            : okCount > 0
              ? "partial"
              : "failed";

    const updated = await prisma.post.update({
      where: { id: post.id },
      data: { status: finalStatus },
      include: { channels: true },
    });

    if (okCount > 0 && !scheduledDate) {
      await prisma.activityLog.create({
        data: {
          userId: session.userId,
          type: "post",
          postId: post.id,
          pageId: page.id,
          message: `Published to ${page.name} (${publisher.mode} mode)`,
        },
      });
    }

    return NextResponse.json({ post: updated, mode: publisher.mode }, { status: 201 });
  }

  return NextResponse.json({ post }, { status: 201 });
}
