import { randomUUID } from "node:crypto";
import path from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), "../../.env.local"), override: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Missing DATABASE_URL");
}

const pool = new pg.Pool({ connectionString });

function kolkataDateStr(daysAgo: number): string {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  ist.setDate(ist.getDate() - daysAgo);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  const d = String(ist.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function kolkataTime(daysAgo: number, hour: number, minute: number): Date {
  const dateStr = kolkataDateStr(daysAgo);
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${dateStr}T${hh}:${mm}:00+05:30`);
}

const SWATCH_URLS = [
  "/seed/swatch-sand.svg",
  "/seed/swatch-sage.svg",
  "/seed/swatch-blush.svg",
  "/seed/swatch-slate.svg",
  "/seed/swatch-oat.svg",
];

function makeMedia(prefix: string, count: number, offset: number) {
  return Array.from({ length: count }, (_, i) => {
    const url = SWATCH_URLS[(i + offset) % SWATCH_URLS.length]!;
    return {
      id: `${prefix}-${i}`,
      type: "image",
      url,
      thumbUrl: url,
      width: 1200,
      height: 1500,
      sizeBytes: 185000 + i * 4200,
      hash: `seed-${prefix}-${i}`,
      isCover: i === 0,
    };
  });
}

async function seedPost(opts: {
  userId: string;
  pageId: string;
  pageName: string;
  caption: string;
  album: string;
  prefix: string;
  count: number;
  daysAgo: number;
  hour: number;
  minute: number;
  offset: number;
}) {
  const postId = `seed_${randomUUID().slice(0, 12)}`;
  const createdAt = kolkataTime(opts.daysAgo, opts.hour, opts.minute);
  const postedAt = new Date(createdAt.getTime() + 60_000);
  const takenOn = kolkataDateStr(opts.daysAgo);
  const media = makeMedia(opts.prefix, opts.count, opts.offset);

  await pool.query(
    `INSERT INTO "Post" ("id", "userId", "pageId", "caption", "album", "media", "takenOn", "status", "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::date, 'posted', $8)`,
    [postId, opts.userId, opts.pageId, opts.caption, opts.album, JSON.stringify(media), takenOn, createdAt]
  );

  for (const ch of ["facebook", "instagram", "story"] as const) {
    const isFb = ch === "facebook";
    await pool.query(
      `INSERT INTO "PostChannel" ("id", "postId", "pageId", "channel", "status", "externalId", "postedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `ch_${randomUUID().slice(0, 12)}`,
        postId,
        opts.pageId,
        ch,
        isFb ? "posted" : "off",
        isFb ? `mock_fb_${opts.prefix}` : null,
        isFb ? postedAt : null,
      ]
    );
  }

  await pool.query(
    `INSERT INTO "ActivityLog" ("id", "userId", "type", "postId", "pageId", "message", "createdAt")
     VALUES ($1, $2, 'upload', $3, $4, $5, $6)`,
    [
      `log_${randomUUID().slice(0, 12)}`,
      opts.userId,
      postId,
      opts.pageId,
      `${opts.count} photos uploaded for ${opts.pageName}`,
      createdAt,
    ]
  );
}

async function main() {
  const userRes = await pool.query(`SELECT "id", "name" FROM "User" ORDER BY "createdAt" ASC LIMIT 1`);
  const user = userRes.rows[0] as { id: string; name: string } | undefined;
  if (!user) {
    console.log("No user found yet. Log in with Facebook first, then run db:seed.");
    return;
  }

  const pagesRes = await pool.query(
    `SELECT "id", "name" FROM "Page" WHERE "userId" = $1 ORDER BY "name" ASC`,
    [user.id]
  );
  const pages = pagesRes.rows as Array<{ id: string; name: string }>;
  if (pages.length === 0) {
    console.log("No connected Pages found yet. Log in with Facebook first, then run db:seed.");
    return;
  }

  const existingRes = await pool.query(`SELECT count(*)::int AS cnt FROM "Post" WHERE "userId" = $1`, [
    user.id,
  ]);
  const existingCount = (existingRes.rows[0] as { cnt: number }).cnt;
  if (existingCount > 0) {
    console.log(`User ${user.name} already has ${existingCount} posts — skipping seed.`);
    return;
  }

  const firstPage = pages[0]!;
  await seedPost({
    userId: user.id,
    pageId: firstPage.id,
    pageName: firstPage.name,
    caption: `${firstPage.name} ki latest photos. Thank you for the love!`,
    album: `${firstPage.name} Shoot`,
    prefix: "p1",
    count: 12,
    daysAgo: 0,
    hour: 11,
    minute: 20,
    offset: 0,
  });

  if (pages[1]) {
    const secondPage = pages[1];
    await seedPost({
      userId: user.id,
      pageId: secondPage.id,
      pageName: secondPage.name,
      caption: `Highlights from ${secondPage.name}`,
      album: "Winter Collection",
      prefix: "p2",
      count: 8,
      daysAgo: 2,
      hour: 9,
      minute: 50,
      offset: 2,
    });
  }

  console.log(`Seeded sample posts on your ${Math.min(pages.length, 2)} connected Facebook Pages for ${user.name}.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
