# Multi-Page Publisher — Architecture (v3)

A web app where users log in with Facebook (that login is also the connection to their Pages), the app imports the Facebook Pages (and linked Instagram Business accounts) they manage, and each user composes a post and publishes or schedules it to any selection of their pages.

## 1. Goals / Non-goals

**Goals**
- "Login with Facebook" is the only login. It also connects Pages.
- Import all managed Pages + linked IG Business accounts.
- Compose post (text + image/video), pick pages, publish now or schedule.
- Per-page status (published / failed / retrying) with error messages.
- Logging in again = reconnecting (fixes expired/invalid tokens).

**Non-goals (v1)**
- No passwords, no browser automation / scraping. Official Graph API only.
- User-scoped data isolation (`userId` on all Pages and Posts).
- No analytics, comments, DMs.

## 2. Stack

| Concern | Choice |
|---|---|
| Monorepo | Turborepo, npm workspaces |
| Web + API | Next.js (App Router) on Vercel |
| Auth | Custom Facebook Login (OAuth) + signed session cookie (`jose` JWT). No Clerk, no Auth.js |
| Background jobs | Upstash QStash (HTTP queue, retries, flow control, schedules) |
| DB | Neon (serverless Postgres) + Prisma ORM, via `@prisma/adapter-neon` |
| Media storage | Vercel Blob (or R2 / Cloudinary). Instagram needs **public https URLs** |
| Language | TypeScript everywhere |

## 3. Repo layout (feature-based)

```
.
├─ docs/
│  └─ architecture.md
├─ apps/
│  └─ web/
│     ├─ app/
│     │  ├─ (auth)/
│     │  │  └─ login/                       # "Login with Facebook" button (URL: /login)
│     │  ├─ dashboard/                      # pages list + status
│     │  ├─ compose/                        # create post, pick pages, schedule
│     │  ├─ posts/                          # history + per-page results
│     │  └─ api/                            # thin route handlers delegating to features/
│     │     ├─ auth/facebook/route.ts       # start OAuth (sets state cookie)
│     │     ├─ auth/facebook/callback/route.ts # verify, exchange, sync pages, set session
│     │     ├─ auth/logout/route.ts
│     │     ├─ pages/sync/route.ts          # manual re-sync
│     │     ├─ posts/route.ts               # create post + targets, enqueue
│     │     ├─ upload/route.ts              # Blob client-upload token
│     │     └─ jobs/                        # QStash-only endpoints
│     │        ├─ dispatch-due/route.ts
│     │        ├─ publish-target/route.ts
│     │        └─ check-ig-container/route.ts
│     ├─ features/
│     │  ├─ auth/                           # feature-based auth module (OAuth, session, allowlist, UI)
│     │  │  ├─ components/
│     │  │  ├─ hooks/
│     │  │  ├─ lib/
│     │  │  ├─ schemas/
│     │  │  └─ types/
│     │  ├─ pages/
│     │  │  ├─ components/
│     │  │  ├─ hooks/
│     │  │  ├─ lib/
│     │  │  └─ types/
│     │  ├─ compose/
│     │  │  ├─ components/
│     │  │  ├─ hooks/
│     │  │  ├─ lib/
│     │  │  └─ types/
│     │  └─ posts/
│     │     ├─ components/
│     │     ├─ hooks/
│     │     ├─ lib/
│     │     └─ types/
│     ├─ lib/                               # shared app-level utilities
│     └─ middleware.ts                      # session check (thin wrapper over features/auth/lib)
├─ packages/
│  ├─ db/                                   # Prisma schema, migrations, generated client, PrismaClient singleton
│  │  ├─ prisma/migrations/
│  │  └─ src/
│  ├─ meta/src/                             # typed Graph API client: oauth, pages sync, FB + IG publishing, error classifier
│  ├─ queue/src/                            # QStash client wrapper (publish, batch, flow control)
│  ├─ crypto/src/                           # AES-256-GCM encrypt/decrypt helpers
│  ├─ types/src/                            # shared zod schemas + TS types
│  └─ config/                               # shared tsconfig, eslint
│     ├─ eslint/
│     └─ tsconfig/
├─ turbo.json
├─ package.json                             # npm workspaces
└─ .env.example
```

## 4. Auth design (Facebook login only)

**Login = connect.** One OAuth flow does both: identifies the user and grants Page access.

1. `GET /api/auth/facebook` → create random `state`, store in httpOnly cookie → redirect to Facebook OAuth dialog.
2. Scopes: `public_profile`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, plus `business_management` only if Business-Portfolio pages don't show up without it.
3. `GET /api/auth/facebook/callback`:
   - verify `state`
   - exchange `code` → short-lived user token → **long-lived** user token
   - `GET /me?fields=id,name` → `metaUserId`
   - **Optional allowlist check:** if `OWNER_META_USER_ID` is set, `metaUserId` must match it; if blank, any Facebook user can log in (multi-user mode).
   - upsert `User` with encrypted long-lived token
   - sync pages (section 6.1)
   - set session cookie (`jose` signed JWT, httpOnly, secure, sameSite=lax, 7 days) → redirect to `/dashboard`
4. `middleware.ts` verifies the session cookie on everything except `/login`, `/api/auth/*`, and `/api/jobs/*` (jobs are protected by QStash signature instead). Every authenticated query/mutation scopes by `session.userId`.

**Tradeoff to accept:** if a user's Facebook account is locked, they can't log in. Fine for v1. (Optional later: fallback password.)

## 5. Data model (Prisma, in `packages/db/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client"
  output   = "./generated"
}

datasource db {
  provider = "postgresql"
}

enum TokenStatus  { active invalid }
enum PageStatus   { active needs_reconnect }
enum PostStatus   { draft scheduled publishing done partial failed cancelled }
enum Platform     { facebook instagram }
enum TargetStatus { scheduled queued publishing awaiting_ig published failed }

model User {
  id                    String      @id @default(cuid())
  metaUserId            String      @unique
  name                  String
  longLivedUserTokenEnc String
  tokenStatus           TokenStatus @default(active)
  lastLoginAt           DateTime    @default(now())
  createdAt             DateTime    @default(now())
  pages                 Page[]
  posts                 Post[]
}

model Page {
  id           String     @id @default(cuid())
  userId       String
  user         User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  fbPageId     String
  name         String
  pageTokenEnc String
  igUserId     String?
  igUsername   String?
  status       PageStatus @default(active)
  lastSyncedAt DateTime   @default(now())
  targets      PostTarget[]

  @@unique([userId, fbPageId])
}

model Post {
  id          String       @id @default(cuid())
  userId      String
  user        User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  text        String
  media       Json         @default("[]")   // [{ type: "image" | "video", url: string }]
  scheduledAt DateTime?
  status      PostStatus   @default(draft)
  createdAt   DateTime     @default(now())
  targets     PostTarget[]

  @@index([userId, createdAt])
}

model PostTarget {
  id             String       @id @default(cuid())
  postId         String
  post           Post         @relation(fields: [postId], references: [id], onDelete: Cascade)
  pageId         String
  page           Page         @relation(fields: [pageId], references: [id], onDelete: Cascade)
  platform       Platform
  status         TargetStatus @default(queued)
  scheduledAt    DateTime?
  igContainerId  String?
  igChecks       Int          @default(0)
  externalId     String?
  error          String?
  attempts       Int          @default(0)
  publishedAt    DateTime?
  updatedAt      DateTime     @updatedAt

  @@index([status, scheduledAt])
  @@index([postId])
}
```

All tokens are encrypted at rest (AES-256-GCM) before they hit the DB. Never log tokens.

### DB connection (Neon + Prisma)
- Neon gives two connection strings. **`DATABASE_URL`** = pooled (host contains `-pooler`), used by the app at runtime. **`DIRECT_URL`** = direct (non-pooled), used only by the Prisma CLI for migrations.
- `prisma.config.ts` points the CLI at `DIRECT_URL`.
- Runtime client uses the Neon driver adapter:
  ```ts
  import { PrismaClient } from "./generated/client";
  import { PrismaNeon } from "@prisma/adapter-neon";

  const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL });
  export const prisma = globalThis.__prisma ?? new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== "production") globalThis.__prisma = prisma;
  ```
- Prisma's config/import paths change between major versions. Follow the current Prisma docs for the installed version rather than copying this snippet blindly.
- Run migrations with `prisma migrate deploy` in the build/deploy step, never `migrate dev` against production.

## 6. Key flows

### 6.1 Page sync
`GET /me/accounts?fields=id,name,access_token,instagram_business_account&limit=100`, **follow `paging.next`** until done. Upsert `Page` docs with encrypted page tokens and `igUserId`. Pages not granted by the user simply don't appear.

### 6.2 Create a post
1. Compose UI uploads media directly to Vercel Blob (client upload) → public URLs.
2. `POST /api/posts` validates (zod), creates `Post` + one `PostTarget` per (page, platform).
3. **Publish now:** targets set to `queued`, then enqueue one QStash message per target (batch) to `/api/jobs/publish-target`.
4. **Schedule:** targets set to `scheduled` with `scheduledAt`. Nothing is enqueued yet (see 6.3).

### 6.3 Scheduling (DB is the source of truth)
Don't use per-message long delays (max delay depends on the QStash plan). Instead:
- Create **one QStash Schedule**, cron `* * * * *`, calling `POST /api/jobs/dispatch-due`.
- `dispatch-due`: find targets where `status=scheduled AND scheduledAt <= now` (limit ~200). Claim them atomically in ONE query so overlapping runs can't grab the same rows, then batch-publish the returned ids to `/api/jobs/publish-target`:
  ```sql
  UPDATE "PostTarget" SET status = 'queued'
  WHERE id IN (
    SELECT id FROM "PostTarget"
    WHERE status = 'scheduled' AND "scheduledAt" <= now()
    ORDER BY "scheduledAt" LIMIT 200
    FOR UPDATE SKIP LOCKED
  ) RETURNING id;
  ```
  (Run via `prisma.$queryRaw`.)
- Also in `dispatch-due`: targets stuck in `publishing` for >10 min → mark `failed` with "outcome unknown, check the page" (do NOT auto-retry, to avoid duplicate posts).
- Side benefit: editing or cancelling a scheduled post is just a DB update. Granularity is ~1 minute.

### 6.4 Rate control
When enqueueing publish messages, use QStash **flow control**: key `meta-publish`, `parallelism=5` (optionally also a `rate`/`period`). QStash holds extra messages in a waitlist, so 100 pages don't hit Meta at once.

### 6.5 `/api/jobs/publish-target` (one target per call, must be short)
1. Verify QStash signature.
2. Atomic claim: `prisma.postTarget.updateMany({ where: { id, status: 'queued' }, data: { status: 'publishing', attempts: { increment: 1 } } })`. If `count !== 1` → return 200 (duplicate delivery).
3. **Facebook:** text → `POST /{page-id}/feed`; image → `/photos` (`url`, `caption`); video → `/videos` (`file_url`, `description`). On success store `externalId`, status `published`.
4. **Instagram:** `POST /{ig-user-id}/media` (create container) → store `igContainerId`, status `awaiting_ig` → enqueue `/api/jobs/check-ig-container` with a delay (e.g. 15s). Check `/{ig-user-id}/content_publishing_limit` first.
5. Error handling via the classifier in `packages/meta`:
   - **Transient** (network, 5xx, Meta rate-limit codes): set back to `queued`, return HTTP 500 so QStash retries (configure retries ~3 with growing delay).
   - **Permanent** (token invalid code 190, permission errors, bad media): set `failed` with the error message, return HTTP 200 (no retry). For token/permission errors also mark `Page.status=needs_reconnect`.

### 6.6 `/api/jobs/check-ig-container`
Poll container `status_code`:
- `FINISHED` → `POST /{ig-user-id}/media_publish` → `published`, store `externalId`.
- `IN_PROGRESS` → increment `igChecks`, re-enqueue itself with delay (stop after ~20 checks → `failed`).
- `ERROR`/`EXPIRED` → `failed`.

### 6.7 Post status roll-up
After each target finishes, if all targets of the post are terminal, set `Post.status` to `done` / `partial` / `failed`.

## 7. Vercel + QStash gotchas
- Every job endpoint verifies the QStash signature (`@upstash/qstash` Receiver / `verifySignatureAppRouter`).
- **Vercel Deployment Protection** can block QStash calls to preview deployments. Use production URL for QStash, or configure a protection bypass.
- Each handler stays far below the function timeout; never loop/poll inside one request.
- Handlers must be idempotent (QStash can redeliver).
- Prisma + Neon: use the **pooled** `DATABASE_URL` at runtime (with `@prisma/adapter-neon`) and the **direct** `DIRECT_URL` only for migrations. Keep job routes on the Node.js runtime. Cache the PrismaClient on `globalThis` in dev.
- Verify current QStash plan limits (message size, retries, max delay, flow control) in the Upstash docs before launch.

## 8. Security
- Session cookie: httpOnly, secure, sameSite=lax, signed with `SESSION_SECRET`.
- OAuth `state` mandatory (CSRF).
- Tokens encrypted at rest; secrets only in env; nothing sensitive in client code or logs.
- Add privacy policy page + data-deletion callback URL (Meta requires these before going Live).

## 9. Meta app setup (manual)
- Create a Meta app (Business type) with **Facebook Login** (+ Instagram product).
- Keep it in **Development mode**; the owner must have a role on the app (Admin/Developer/Tester) to log in. Test with 2–3 pages first.
- If dev mode can't reach all pages, apply for Advanced Access (App Review + Business Verification).
- Valid OAuth redirect URI: `https://<domain>/api/auth/facebook/callback` (+ localhost for dev).

## 10. Environment variables
```
APP_URL=
DATABASE_URL=                # Neon POOLED connection string (host has -pooler)
DIRECT_URL=                  # Neon DIRECT connection string (for Prisma CLI / migrations)
META_APP_ID=
META_APP_SECRET=
META_REDIRECT_URI=
META_GRAPH_VERSION=          # latest stable Graph API version
OWNER_META_USER_ID=          # Optional: restrict to one Meta user ID; blank = multi-user
SESSION_SECRET=              # 32+ random bytes
TOKEN_ENCRYPTION_KEY=        # 32 bytes, base64
BLOB_READ_WRITE_TOKEN=
QSTASH_URL=
QSTASH_TOKEN=
QSTASH_CURRENT_SIGNING_KEY=
QSTASH_NEXT_SIGNING_KEY=
```

## 11. Build order for the agent
(Stop after each step and let me test.)
1. Turborepo + npm workspaces scaffold, Next.js app, shared config.
2. `packages/db` (Prisma schema, first migration, Neon adapter client singleton) and `packages/crypto`.
3. Facebook login + session cookie + middleware + owner allowlist.
4. Page sync with pagination + dashboard page list.
5. `packages/meta` Facebook publishing (text/photo/video) + `packages/queue`.
6. Compose UI + `POST /api/posts` + `publish-target` (Facebook only, publish now) with flow control.
7. Scheduling: `dispatch-due` + QStash Schedule setup script (`npm run qstash:setup`).
8. Instagram: container → `check-ig-container` → publish.
9. Reconnect banners, retry-failed-targets button, post status roll-up.

## 12. Open questions
- Facebook only or Instagram too in v1? (Build order assumes FB first.)
- Are some pages owned by a Business Portfolio where the owner only has task-level access? Test their visibility in `/me/accounts` early.
