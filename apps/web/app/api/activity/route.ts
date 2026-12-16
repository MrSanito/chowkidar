import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey, getLastNDaysKeys } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const pageId = req.nextUrl.searchParams.get("pageId") || undefined;
  const daysParam = Number(req.nextUrl.searchParams.get("days") ?? "7");
  const days = Number.isFinite(daysParam) && daysParam > 0 ? Math.min(daysParam, 90) : 7;

  const dayKeys = getLastNDaysKeys(days);
  const oldestKey = dayKeys[dayKeys.length - 1]!;

  const posts = await prisma.post.findMany({
    where: {
      userId: session.userId,
      deletedAt: null,
      ...(pageId ? { pageId } : {}),
      takenOn: { gte: new Date(`${oldestKey}T00:00:00.000Z`) },
    },
    orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
    include: {
      page: { select: { id: true, name: true } },
      channels: true,
    },
  });

  const byDay = new Map<string, typeof posts>();
  for (const post of posts) {
    const key = getDbDateKey(post.takenOn);
    const list = byDay.get(key) ?? [];
    list.push(post);
    byDay.set(key, list);
  }

  const groups = dayKeys.map((dateKey) => {
    const entries = byDay.get(dateKey) ?? [];
    const mapped = entries.map((p) => {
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
        thumbs: media.slice(0, 3).map((m) => m.thumbUrl),
        channels: p.channels.map((ch) => ({
          channel: ch.channel,
          status: ch.status,
          externalId: ch.externalId,
          error: ch.error,
        })),
      };
    });

    return {
      dateKey,
      totalPhotos: mapped.reduce((sum, e) => sum + e.photoCount, 0),
      pageCount: new Set(mapped.map((e) => e.pageId)).size,
      entries: mapped,
    };
  });

  return NextResponse.json({ groups });
}
