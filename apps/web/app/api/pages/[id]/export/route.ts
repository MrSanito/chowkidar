import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@mpp/db";
import { requireApiSession } from "@/lib/api-auth";
import { getDbDateKey } from "@/lib/dates";
import { parseMedia } from "@/lib/media";

export const runtime = "nodejs";

function csvEscape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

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
      },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const lines = [
    ["Date", "Album", "Photos", "Status", "Caption"].join(","),
    ...page.posts.map((p) =>
      [
        getDbDateKey(p.takenOn),
        csvEscape(p.album),
        String(parseMedia(p.media).length),
        p.status,
        csvEscape(p.caption),
      ].join(",")
    ),
  ];

  const filename = `${page.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-history.csv`;
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
