# Multi-Page Publisher

A full-stack web application where users sign in with Facebook to connect their managed **Facebook Pages** (and linked **Instagram Business accounts**), compose posts, and publish or schedule them across any selection of pages using the official **Meta Graph API**.

> Multi-user by default (all data is scoped by `userId`). Can optionally be locked to a single owner by setting `OWNER_META_USER_ID`.

For the full system design, job workflows, and security model, see [docs/architecture.md](docs/architecture.md).

---

## Project Status

### Implemented (Steps 1–3)
- [x] Turborepo + npm workspaces monorepo (`apps/web`, `packages/*`)
- [x] Shared TypeScript configs (`@mpp/config`)
- [x] AES-256-GCM token encryption package (`@mpp/crypto`)
- [x] Prisma 7 schema, initial migration (`20261215175611_init`), and dual Postgres adapter (`@mpp/db`: `PrismaPg` for local Docker/standard Postgres, `PrismaNeon` for Neon)
- [x] Meta Graph API OAuth & paginated Page sync client (`@mpp/meta`)
- [x] Multi-user Facebook Login (`GET /api/auth/facebook`, `GET /api/auth/facebook/callback`, `POST /api/auth/logout`)
- [x] Stateless `jose` HS256 JWT session cookie (`mpp_session`, 7-day TTL, `httpOnly`) + `middleware.ts` route protection
- [x] Optional owner allowlist (`OWNER_META_USER_ID`)
- [x] DaisyUI 5 (`night` theme) `/login` page and `/dashboard` Connected Pages view

### Planned Next (Steps 5–9)
- [ ] Facebook Page publishing in `@mpp/meta` (text `/feed`, image `/photos`, video `/videos`) + error classifier
- [ ] Upstash QStash client wrapper (`@mpp/queue`) with `meta-publish` flow control
- [ ] `/compose` UI, Vercel Blob client upload (`/api/upload`), `POST /api/posts`, and `/api/pages/sync`
- [ ] Background job handlers: `/api/jobs/publish-target`, `/api/jobs/dispatch-due` (1-min QStash schedule), `/api/jobs/check-ig-container`
- [ ] `/posts` history page, post status roll-up, reconnect banners, and retry-failed-targets button

---

## Tech Stack

| Concern | Choice |
| --- | --- |
| Monorepo | Turborepo 2, npm workspaces (`npm@11.21.3`, Node `>=20`) |
| Web & API | Next.js 15 (App Router, Turbopack), React 19, TypeScript |
| Styling | Tailwind CSS v4 + DaisyUI 5 (`night` theme) |
| Auth & Sessions | Custom Facebook OAuth 2.0 + signed `jose` HS256 JWT cookie |
| Token Encryption | Node `crypto` AES-256-GCM (`iv:authTag:ciphertext`) |
| Database & ORM | PostgreSQL (Docker locally, Neon in prod) + Prisma 7 (`@prisma/adapter-pg` / `@prisma/adapter-neon`) |
| Background Jobs *(planned)* | Upstash QStash (HTTP queue, retries, flow control, cron schedule) |
| Media Storage *(planned)* | Vercel Blob (public HTTPS URLs required by Instagram) |

---

## Repository Structure

```text
.
├─ docs/
│  └─ architecture.md                    # Full architecture & design spec
├─ apps/
│  └─ web/                               # Next.js 15 App Router (@mpp/web)
│     ├─ app/
│     │  ├─ (auth)/login/page.tsx        # DaisyUI "Continue with Facebook" page
│     │  ├─ dashboard/page.tsx           # Connected Pages list + reconnect/logout
│     │  ├─ compose/                     # (planned) Compose post UI
│     │  ├─ posts/                       # (planned) Post history + per-page status
│     │  ├─ api/
│     │  │  ├─ auth/
│     │  │  │  ├─ facebook/route.ts          # Start OAuth (sets fb_oauth_state cookie)
│     │  │  │  ├─ facebook/callback/route.ts # Verify state, exchange tokens, sync pages, set session
│     │  │  │  └─ logout/route.ts            # Clear session cookie
│     │  │  ├─ pages/sync/               # (planned) Manual page re-sync
│     │  │  ├─ posts/                    # (planned) Create post + targets
│     │  │  ├─ upload/                   # (planned) Vercel Blob upload token
│     │  │  └─ jobs/                     # (planned) QStash-verified endpoints
│     │  ├─ globals.css                  # Tailwind v4 + DaisyUI 5 plugin config
│     │  ├─ layout.tsx                   # Root layout (data-theme="night")
│     │  └─ page.tsx                     # Redirects to /dashboard
│     ├─ features/
│     │  └─ auth/lib/
│     │     ├─ allowlist.ts              # Optional OWNER_META_USER_ID check
│     │     ├─ session.ts                # jose JWT sign/verify + cookie helpers
│     │     └─ sync-pages.ts             # Encrypt page tokens & upsert Page rows
│     ├─ middleware.ts                   # Protects routes except /login, /api/auth/*, /api/jobs/*
│     └─ next.config.ts                  # Loads root .env / .env.local + transpiles workspace pkgs
├─ packages/
│  ├─ config/tsconfig/                   # Shared base & Next.js tsconfigs (@mpp/config)
│  ├─ crypto/src/index.ts                # AES-256-GCM encryptToken / decryptToken (@mpp/crypto)
│  ├─ db/                                # Prisma 7 schema, migrations, lazy PrismaClient (@mpp/db)
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  └─ migrations/20261215175611_init/
│  │  ├─ prisma.config.ts
│  │  └─ src/index.ts
│  ├─ meta/src/                          # Meta Graph API client (@mpp/meta)
│  │  ├─ oauth.ts                        # Auth URL, token exchanges, GET /me, IPv4 preference
│  │  ├─ pages.ts                        # Paginated GET /me/accounts page fetcher
│  │  └─ index.ts
│  ├─ queue/src/                         # (planned) Upstash QStash wrapper
│  └─ types/src/                         # (planned) Shared Zod schemas & TS types
├─ .env.example                          # Environment variable template (no real secrets)
├─ package.json
└─ turbo.json
```

---

## How Auth & Token Storage Work

**Login = Connect.** Signing in with Facebook authenticates the user and syncs/refreshes all of their managed Pages in one flow:

```text
Browser                    Next.js (/api/auth/*)                 Meta Graph API
  │                                 │                                  │
  ├─ GET /api/auth/facebook ───────▶│                                  │
  │                                 ├─ generate random `state`         │
  │◀─ 307 Redirect + state cookie ──┤  (httpOnly fb_oauth_state, 10m)  │
  │                                                                    │
  ├─ User approves scopes on Facebook ────────────────────────────────▶│
  │                                                                    │
  │◀─ 307 /api/auth/facebook/callback?code=...&state=... ──────────────┤
  │                                 │                                  │
  ├─ GET /api/auth/facebook/callback▶                                  │
  │                                 ├─ 1. Verify `state` == cookie     │
  │                                 ├─ 2. Exchange code ─▶ short ─▶ long-lived user token
  │                                 ├─ 3. GET /me?fields=id,name       │
  │                                 ├─ 4. Optional OWNER_META_USER_ID check
  │                                 ├─ 5. AES-256-GCM encrypt & upsert `User`
  │                                 ├─ 6. Paginated GET /me/accounts ─▶ encrypt & upsert `Page`s
  │                                 ├─ 7. Sign 7d `jose` JWT ─▶ `mpp_session` cookie
  │◀─ 307 /dashboard ───────────────┤                                  │
```

### Requested Meta Scopes
Defined in `packages/meta/src/oauth.ts`:
- `public_profile`
- `pages_show_list`
- `pages_read_engagement`
- `pages_manage_posts`
- `instagram_basic`
- `instagram_content_publish`
- `business_management` *(required so Pages managed via Meta Business Portfolios / New Pages Experience appear in `/me/accounts`)*

### Token Storage
| Token | Storage | Protection | Purpose |
| --- | --- | --- | --- |
| Long-lived User Token | Postgres (`User.longLivedUserTokenEnc`) | AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) | Re-syncing Pages via `/me/accounts` |
| Page Access Tokens | Postgres (`Page.pageTokenEnc`) | AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) | Background publishing per FB Page / IG account |
| App Session Token | Browser cookie (`mpp_session`) | `jose` HS256 JWT (`SESSION_SECRET`), `httpOnly`, `sameSite=lax`, 7d | Authenticating browser requests |

---

## Database Schema

Defined in [packages/db/prisma/schema.prisma](packages/db/prisma/schema.prisma):
- **`User`**: `metaUserId` (unique), `name`, `longLivedUserTokenEnc`, `tokenStatus` (`active` | `invalid`), `lastLoginAt`.
- **`Page`**: `userId`, `fbPageId` (`@@unique([userId, fbPageId])`), `name`, `pageTokenEnc`, `igUserId?`, `igUsername?`, `status` (`active` | `needs_reconnect`), `lastSyncedAt`.
- **`Post`**: `userId`, `text`, `media` (`Json`), `scheduledAt?`, `status` (`draft` | `scheduled` | `publishing` | `done` | `partial` | `failed` | `cancelled`).
- **`PostTarget`**: `postId`, `pageId`, `platform` (`facebook` | `instagram`), `status` (`scheduled` | `queued` | `publishing` | `awaiting_ig` | `published` | `failed`), `scheduledAt?`, `igContainerId?`, `igChecks`, `externalId?`, `error?`, `attempts`, `publishedAt?`.

### Dual Adapter (Local Docker + Neon)
[packages/db/src/index.ts](packages/db/src/index.ts) automatically chooses the driver adapter based on `DATABASE_URL`:
- URLs containing `neon.tech` use **`@prisma/adapter-neon`** (`PrismaNeon`).
- All other PostgreSQL URLs (e.g. local Docker) use **`@prisma/adapter-pg`** (`PrismaPg`).
- The client is wrapped in a lazy `Proxy` so `next build` does not fail if `DATABASE_URL` is absent at build time.

---

## Environment Variables

Copy `.env.example` to `.env` (and/or `.env.local` for local overrides). **Never commit `.env` or `.env.local`** — both are gitignored.

| Variable | Required | Description |
| --- | --- | --- |
| `APP_URL` | Yes | Base URL (`http://localhost:3000` locally, Vercel URL in prod) |
| `DATABASE_URL` | Yes | Runtime Postgres URL (Neon pooled `-pooler` string in prod, or local Docker URL) |
| `DIRECT_URL` | Yes (CLI) | Direct Postgres URL for Prisma migrations (`prisma.config.ts`) |
| `META_APP_ID` | Yes | Meta App ID from developers.facebook.com |
| `META_APP_SECRET` | Yes | Meta App Secret (keep server-side only) |
| `META_REDIRECT_URI` | Yes | Must match Meta App settings (`http://localhost:3000/api/auth/facebook/callback`) |
| `META_GRAPH_VERSION` | Optional | Graph API version (defaults to `v22.0`) |
| `OWNER_META_USER_ID` | Optional | Restrict login to one Meta user ID; leave blank for multi-user mode |
| `SESSION_SECRET` | Yes | Random secret (32+ chars) used to sign `jose` session JWTs |
| `TOKEN_ENCRYPTION_KEY` | Yes | Exactly 32 random bytes, base64-encoded (for AES-256-GCM) |
| `BLOB_READ_WRITE_TOKEN` | Planned | Vercel Blob token for media uploads |
| `QSTASH_URL` | Planned | Regional QStash URL (if not using default, e.g. `https://qstash-eu-central-1.upstash.io`) |
| `QSTASH_TOKEN` | Planned | Upstash QStash API token |
| `QSTASH_CURRENT_SIGNING_KEY` | Planned | QStash webhook signature verification key |
| `QSTASH_NEXT_SIGNING_KEY` | Planned | QStash rotated webhook signature verification key |

Generate `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY`:
```powershell
node -e "const c=require('crypto'); console.log('SESSION_SECRET=' + c.randomBytes(32).toString('hex')); console.log('TOKEN_ENCRYPTION_KEY=' + c.randomBytes(32).toString('base64'));"
```

> **Monorepo env loading:** `apps/web/next.config.ts` loads the root `.env` first and then `.env.local`, skipping empty values and stripping inline `#` comments (even when no value precedes `#`).

---

## Local Development Setup

### 1. Meta App Configuration
1. Create a **Business**-type app at [developers.facebook.com](https://developers.facebook.com/).
2. Add the **Facebook Login** product (and **Instagram** when ready).
3. Keep the app in **Development mode** and ensure your Facebook account has an **Admin / Developer / Tester** role.
4. Under **Facebook Login → Settings → Valid OAuth Redirect URIs**, add:
   - `http://localhost:3000/api/auth/facebook/callback`
   - *(Production)* `https://<your-domain>/api/auth/facebook/callback`

### 2. Install Dependencies
```powershell
npm install
```

### 3. Configure `.env`
```powershell
Copy-Item .env.example .env
```
Fill in `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`, `META_GRAPH_VERSION`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, and your Postgres URLs.

### 4. Start Local PostgreSQL (Docker)
```powershell
docker run -d --name mpp-postgres `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=mpp `
  -p 5432:5432 `
  -v mpp_pgdata:/var/lib/postgresql/data `
  --restart unless-stopped `
  postgres:16-alpine
```
Set in `.env` (and `.env.local` if present):
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mpp
DIRECT_URL=postgresql://postgres:postgres@localhost:5432/mpp
```

### 5. Generate Prisma Client & Apply Migrations
```powershell
npm run db:generate
npm run db:migrate -- -- --name init
```
*(If prompted interactively for a migration name, enter `init` or any descriptive name.)*

### 6. Run the App
```powershell
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) — it redirects to `/login`. Click **Continue with Facebook**, approve Page access, and you'll land on `/dashboard` with your synced Pages.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run dev servers via Turborepo (`next dev --turbopack`) |
| `npm run build` | Production build across workspaces |
| `npm run typecheck` | Run `tsc --noEmit` across all workspaces |
| `npm run lint` | Run lint across workspaces |
| `npm run db:generate` | Generate Prisma Client into `packages/db/prisma/generated` |
| `npm run db:migrate` | Run `prisma migrate dev` against `DIRECT_URL` |
| `npm run db:migrate:deploy` | Apply committed migrations in production (`prisma migrate deploy`) |

---

## Troubleshooting & Gotchas

- **Missing Facebook Pages on `/dashboard`:**
  Meta often attaches Pages created under the New Pages Experience or Meta Business Suite to a **Business Portfolio**. Without the `business_management` scope (now included in `packages/meta/src/oauth.ts`), `/me/accounts` hides them. Click **Reconnect Facebook** → **Edit previous settings** and verify all desired Pages are checked (or opt in to all current and future Pages).
- **Root `.env` / `.env.local` values not picked up:**
  Next.js only reads `.env*` from `apps/web/` by default. `apps/web/next.config.ts` loads the root `.env` and `.env.local` automatically (skipping blank placeholders). Always restart `npm run dev` after changing env files.
- **`fetch failed` (~10s timeout) calling `graph.facebook.com` on Windows:**
  On dual-stack/slow Windows networks, Node's `fetch` can time out on IPv6 before falling back to IPv4. `packages/meta/src/oauth.ts` calls `setDefaultResultOrder("ipv4first")` to avoid this. Callback errors also log `err.cause`.
- **`npx kill-port 3000` blocked by NVM (`NVM4602`):**
  Author Software's NVM for Windows checks `npx` packages against the OpenSSF Malicious Packages feed and blocks `kill-port`. Stop a stuck port-3000 process with built-in PowerShell instead:
  ```powershell
  Stop-Process -Id (Get-NetTCPConnection -LocalPort 3000 -State Listen).OwningProcess -Force
  ```
- **IDE shows `Cannot use JSX unless the '--jsx' flag is provided`:**
  `apps/web/tsconfig.json` specifies `"jsx": "preserve"` directly. If your editor still shows stale errors from before `npm install`, run `Ctrl+Shift+P` → **TypeScript: Restart TS Server**.
- **QStash in local dev (once publishing jobs are built):**
  Upstash QStash runs in the cloud and cannot reach `http://localhost:3000` directly—use a tunnel (`ngrok` / `cloudflared`) when testing job callbacks locally.
