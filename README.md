# The Mystical Universe

A fan platform for the [**The Mystical Universe**](https://www.youtube.com/@themysticaluniverse9493) YouTube channel — part ScreenRant-style editorial magazine, part social network, part Discord-style community hub. It ships as **two native clients that share one backend**:

- **Web** — a [Next.js 16](https://nextjs.org) app (App Router, Cache Components).
- **iOS** — a native **SwiftUI** app in [`ios/`](ios/).

Both talk to the **same [Supabase](https://supabase.com) project** (Postgres + Auth + Storage + Realtime), so an account, an article, a watch party, or a server message is identical on either platform — and **feature parity is maintained across both**.

> **One backend, two front ends.** The web app uses Next.js Server Actions and the cookie session. The iOS app reads and writes Postgres **directly** via the Supabase Swift SDK under the *same* Row-Level-Security policies, falling back to a thin `/api/m/*` REST layer only for privileged or secret-bearing work (server creation, invite redemption, LiveKit/CallKit tokens, TMDB, push). Authorization lives in the database (RLS), so both clients are governed by one source of truth.

---

## Platforms at a glance

| | Web | iOS |
| --- | --- | --- |
| Framework | Next.js 16 (App Router, Cache Components) | SwiftUI (iOS 17+) |
| Language | TypeScript / React | Swift |
| Data access | Server Actions + RLS, `use cache` reads | Supabase Swift SDK (direct, RLS) + `/api/m/*` |
| Realtime | Supabase Realtime (postgres changes, broadcast, presence) | Same |
| Voice / video | LiveKit web SDK | LiveKit Swift SDK + **CallKit / VoIP push** |
| Push | Web notifications | **APNs** (alerts + VoIP) |
| Project gen | — | **XcodeGen** (`ios/project.yml`) |

---

## Features

### 📰 Editorial & CMS
- **Public magazine** — featured rail, **trending-this-week** (time-windowed view rollup), latest grid, category rails, collections, article reader, and category/tag/title/author pages with sortable search. Cached content with instant client navigation.
- **Rich article rendering** — themed long-form layout: tables, code, callouts, spoilers, images, YouTube embeds, drop caps, accent/font controls, reading progress, and share.
- **Studio CMS** — authors/admins write Markdown articles & reviews with a block/slash-command editor, hero images, homepage features, publish/unpublish, soft-delete, **revision history**, inline analytics, and a staff **moderation queue**.
- **Smart collections** — rule-based collections with AI-assisted rules, live preview, manual overrides, and a sort cron.
- **YouTube import** — pulls recent uploads from the channel's public RSS feed into draft articles. **No API key required.**

### 🎬 Titles, reviews & discovery
- **TMDB-backed titles** — import movies/shows from TMDB (poster, backdrop, runtime, genres, rating, cast, trailer, providers); browse hubs at `/titles`, `/collections`, `/tags`.
- **Reviews & ratings** — per-title community **average score**, a 0–10 personal rating, **watched** + **watchlist**, rating histogram, and "where to watch" streaming providers.

### 👥 Social
- **Profiles** — avatar + banner upload, bio, social links, karma, badges; public profile at `/author/[username]`.
- **Follow & feed** — follow authors, categories, tags, and titles; a personal **Following feed**, plus a post composer (text, images, link unfurls, polls, attached titles, quotes, scheduled posts, reply scope).
- **Discussions** — threaded comments with editing, Top/New sorting, **@mentions**, upvotes, reporting, and live updates.
- **Direct messages** — 1:1 conversations with realtime delivery and read marks.
- **Notifications** — replies, mentions, reactions, comment upvotes, new followers, with an unread bell.
- **Gamification** — karma (via DB triggers) and a community **leaderboard**; a year-in-review **Wrapped** screen.

### 🛡️ Communities — Discord-style servers
A full community layer that lives alongside the editorial site and is **woven into the movie/TV domain** rather than a generic chat clone.

- **Servers** — create from **templates** (General · Watch club · Review crew · **Title fan**), upload an icon, public or private, discover public servers by **name search** or by title.
- **Channels** — text & voice, categories, and three MU-specific kinds layered on top:
  - **Title channels** — a channel bound to a movie/show; its header shows the poster, year, ★ rating, trailer, streaming providers, watch-count, and inline watched/rate controls.
  - **Spoiler-gated channels** — chat stays hidden behind a gate until the viewer has **marked the title watched** (managers bypass).
  - **Private channels** — visible only to managers + explicitly added members.
- **Chat** — messages with emoji reactions, replies, edits/deletes, image uploads, **@mentions**, **typing indicators**, unread badges, and **pinned messages**.
- **Voice & video** — real-time rooms powered by **LiveKit** (mute, camera, screen-share on web, live presence in the sidebar). iOS additionally supports **1:1 CallKit calls** with VoIP push.
- **Roles & permissions** — custom **colored roles**, assignable badges, and per-channel **role gating**. Roles can be **auto-unlocked by a watched title** (e.g. a "Saw the finale" role that opens the spoiler channel the moment you mark it watched) — a generalization of the spoiler gate into the role system.
- **Invites** — a permanent copy-link per server, **invite-by-@username** (delivered as a DM), expiry/use presets, per-invite analytics, and a rich invite landing page showing the server, member count, and the titles it discusses.
- **Watch parties** — schedule a party, RSVP, attendee list, and party chat.

### 🔔 Notifications & push
- Web in-app notifications, and **APNs** on iOS for alerts plus **VoIP/CallKit** ringing for incoming calls. Notification rows fan out to push via a Supabase database webhook.

### 🔐 Foundations
- **Roles & RLS** — `reader` / `author` / `admin`, plus the community role system, all enforced by Postgres **Row Level Security**. Cross-table visibility checks (channel gating, spoiler logic) run through `SECURITY DEFINER` helpers to stay recursion-free.

---

## Architecture

| Concern | Where |
| --- | --- |
| DB schema + RLS + triggers | `supabase/migrations/*.sql` (run in order) |
| Supabase clients (web) | `src/lib/supabase/{server,browser,proxy}.ts` |
| Session refresh + route gating | `src/proxy.ts` (Next 16 "Proxy" = middleware) |
| Authorization (web DAL) | `src/lib/dal.ts` |
| Cached content reads | `src/lib/queries.ts` (`use cache` + `cacheTag`) |
| Web mutations | `src/lib/actions/*` (Server Actions) |
| Communities (web) | `src/app/(site)/servers/*`, `src/components/servers/*`, `src/lib/servers.ts`, `src/lib/server-admin.ts` |
| Mobile API (privileged) | `src/app/api/m/*` (bearer-token auth via `src/lib/api-auth.ts`) |
| LiveKit token minting | `src/lib/livekit.ts` |
| iOS Supabase client | `ios/MysticalUniverse/Services/SupabaseProvider.swift` |
| iOS data services | `ios/MysticalUniverse/Services/*Service.swift`, `WebAPI.swift` |
| iOS views | `ios/MysticalUniverse/Views/**` |

---

## Repository layout

```
.
├── src/                      # Next.js 16 web app
│   ├── app/(site)/           #   public + community routes
│   ├── app/api/m/            #   mobile REST endpoints (bearer auth)
│   ├── components/           #   React components (incl. servers/*)
│   └── lib/                  #   queries, actions, supabase, livekit, …
├── supabase/
│   ├── migrations/           # ordered SQL: schema, RLS, triggers
│   └── config.toml           # Supabase CLI project config
└── ios/                      # native SwiftUI app
    ├── project.yml           # XcodeGen project definition
    ├── Secrets.xcconfig      # local secrets (gitignored)
    └── MysticalUniverse/
        ├── Models/ Services/ Views/ Theme/
```

---

## Setup

### 1. Backend — Supabase
1. Create a project at [supabase.com](https://supabase.com) → **Project Settings → API**; copy the Project URL, `anon` key, and `service_role` key.
2. Apply migrations **in order**. With the CLI (recommended):
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```
   Or paste each file in `supabase/migrations/` into the **SQL Editor** in order. This creates all tables, RLS policies, triggers, the `media` storage bucket, the social layer, and the full communities system (servers, channels, voice, roles, invites).
3. **Realtime:** the migrations add `channel_messages`, reactions, and `comments` to the `supabase_realtime` publication so chat and discussions update live.

### 2. Web
```bash
cp .env.local.example .env.local     # fill in Supabase URL + keys (+ LiveKit, TMDB, etc.)
npm install
npm run dev                          # http://localhost:3000
```
Optional: `npm run seed` creates demo categories, a demo admin (`admin@mysticaluniverse.test` / `ChangeMe!2026` — **change it**), and sample articles.

Key environment variables (see `.env.local.example` and `ENV_SETUP.md`):

| Var | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase |
| `LIVEKIT_URL` / `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Voice/video |
| `TMDB_READ_TOKEN` | Title import |
| `KLIPY_API_KEY` | GIF picker |
| `NEXT_PUBLIC_YOUTUBE_CHANNEL_ID` | YouTube feed |
| `APNS_*`, `PUSH_HOOK_SECRET` | iOS push (see `ENV_SETUP.md`) |

### 3. iOS
The Xcode project is generated from `ios/project.yml` with **XcodeGen** (the `.xcodeproj` is gitignored), so files stay diff-friendly.
```bash
brew install xcodegen
cd ios
cp Secrets.xcconfig.example Secrets.xcconfig   # fill in Supabase URL + anon key, API base URL, Team ID
xcodegen generate
open MysticalUniverse.xcodeproj
```
Dependencies (Supabase Swift SDK, LiveKit) resolve via Swift Package Manager on first build. Voice + video work with the LiveKit env alone; push/CallKit ringing additionally needs the APNs keys (see `ENV_SETUP.md`). After adding Swift files, re-run `xcodegen generate`.

---

## Roles

New signups are `reader`. Promote in the Supabase dashboard:
```sql
update public.profiles set role = 'admin' where username = 'their_username';
```
Server-level roles (`owner` / `admin` / `member`) plus custom community roles are managed inside each server.

---

## Notes

- **Next.js 16 / Cache Components.** Public content uses the `use cache` directive with tag-based revalidation; key routes export `unstable_instant` for validated instant navigation; middleware is `src/proxy.ts` (the Next 16 rename).
- **RLS as shared authorization.** Because the iOS app talks to Postgres directly, every access rule (channel visibility, role gating, spoiler logic, ownership) is enforced once in the database and applies identically to both clients.
- **Migrations are append-only and ordered.** Always add a new numbered file rather than editing an applied one, and apply via `supabase db push` so local and remote histories stay in sync.
