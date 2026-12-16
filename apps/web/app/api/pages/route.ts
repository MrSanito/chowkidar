import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { session, error } = await requireApiSession();
  if (error) return error;

  const { searchParams } = req.nextUrl;
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const statusParam = searchParams.get("status") ?? "active"; // active | archived | all
  const sort = searchParams.get("sort") ?? "name"; // name | lastUpload

  const pages = await prisma.page.findMany({
    where: {
      userId: session.userId,
      ...(statusParam === "active"
        ? { archived: false }
        : statusParam === "archived"
          ? { archived: true }
          : {}),
    },
    include: {
      posts: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, takenOn: true, createdAt: true, media: true },
      },
    },
    orderBy: { name: "asc" },
  });

  let rows = pages
    .map((page) => {
      const lastPost = page.posts[0] ?? null;
      const totalPhotos = page.posts.reduce((sum, p) => sum + parseMedia(p.media).length, 0);
      return {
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
        totalPosts: page.posts.length,
        totalPhotos,
        lastUploadDate: lastPost ? getDbDateKey(lastPost.takenOn) : null,
        lastUploadAt: lastPost ? lastPost.createdAt.toISOString() : null,
      };
    })
    .filter((p) =>
      !q
        ? true
        : p.name.toLowerCase().includes(q) ||
          (p.igUsername ?? "").toLowerCase().includes(q) ||
          p.fbPageId.includes(q)
    );

  if (sort === "lastUpload") {
    rows = rows.sort((a, b) => {
      if (!a.lastUploadAt && !b.lastUploadAt) return a.name.localeCompare(b.name);
      if (!a.lastUploadAt) return 1;
      if (!b.lastUploadAt) return -1;
      return b.lastUploadAt.localeCompare(a.lastUploadAt);
    });
  }

  return NextResponse.json({ pages: rows });
}
