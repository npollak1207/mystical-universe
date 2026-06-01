# The Mystical Universe

A ScreenRant-style editorial site for the [**The Mystical Universe**](https://www.youtube.com/@themysticaluniverse9493) YouTube channel — long-form features, explainers, and deep dives, with a built-in CMS and YouTube import.

Built with **Next.js 16** (App Router, Cache Components) and **Supabase** (Postgres, Auth, Storage).

## Features

### Editorial (ScreenRant-style)
- **Public magazine site** — featured rail, **trending-this-week** (time-windowed view rollup), latest grid, category rails, collections, article reader, category/tag/title/author pages, search with sort. Cached content with instant client navigation.
- **Browse hubs** — `/titles`, `/collections`, `/tags` index pages plus per-title **average review score** across all its reviews.
- **Studio CMS** — authors/admins write Markdown articles & reviews, set hero images, feature on the homepage, publish/unpublish, manage titles & collections.
- **YouTube import** — pull recent uploads from the channel's public RSS feed into draft articles. **No API key required.**

### Social
- **Rich profiles** — avatar + banner upload, bio, social links, karma, and badges; every member has a public profile (`/author/[username]`) with their articles and recent comments.
- **Follow & feed** — follow authors, categories, tags, and titles (watchlist); a personal **Following feed** at `/feed`.
- **Reactions** — five emoji reactions on every article, alongside bookmarks.
- **Discussions** — threaded comments with **editing, Top/New sorting, @mentions, upvotes, reporting, and live updates** (Supabase Realtime).
- **Notifications** — replies, mentions, reactions, comment upvotes, and new followers, with an unread bell in the header.
- **Gamification** — karma (from upvotes & reactions, via DB triggers) and a community **leaderboard**.
- **Moderation** — reader reports + admin hide/unhide on comments.

### Foundations
- **Roles & RLS** — `reader` / `author` / `admin`, enforced by Postgres Row Level Security on every table.

## Architecture

| Concern | Where |
| --- | --- |
| DB schema + RLS | `supabase/migrations/0001_init.sql` |
| Supabase clients | `src/lib/supabase/{server,browser,proxy}.ts` |
| Session refresh + route gating | `src/proxy.ts` (Next 16 "Proxy" = middleware) |
| Authorization (DAL) | `src/lib/dal.ts` |
| Cached content reads | `src/lib/queries.ts` (`use cache` + `cacheTag`) |
| Mutations | `src/lib/actions/*` (Server Actions) |
| YouTube RSS import | `src/lib/youtube.ts` |

## Setup

### 1. Create a Supabase project
At [supabase.com](https://supabase.com) → New project. Then **Project Settings → API** and copy:
- Project URL
- `anon` public key
- `service_role` key (keep secret)

### 2. Configure env
```bash
cp .env.local.example .env.local
# fill in the values from step 1
```

### 3. Run the database migration
Open the Supabase **SQL Editor** and run each file in `supabase/migrations/` **in order** (`0001` → `0004`). (Or `supabase db push` if you use the CLI.) This creates all tables, RLS policies, triggers, the `media` storage bucket, and the social layer (reactions, follows, notifications, karma, view-stats rollup). `0004` also adds `comments` to the `supabase_realtime` publication so discussions update live.

### 4. Seed sample content (optional)
```bash
npm run seed
```
Creates four categories, a demo admin (`admin@mysticaluniverse.test` / `ChangeMe!2026`), and a few sample articles. **Change that password** after first login.

### 5. Run it
```bash
npm install
npm run dev
```
Open <http://localhost:3000>.

### 6. Import your videos
Log in as an admin → **Studio → Import from YouTube** → paste your channel ID (starts with `UC`, find it at [youtube.com/account_advanced](https://www.youtube.com/account_advanced)). Drafts appear under **My articles** to edit and publish.

## Roles

New signups are `reader`. Promote someone to `author` or `admin` in the Supabase dashboard:
```sql
update public.profiles set role = 'admin' where username = 'their_username';
```

## Notes on this Next.js

This project targets a build of Next.js 16 with **Cache Components** enabled (`cacheComponents: true`). Public content uses the `use cache` directive with tag-based revalidation, and key routes export `unstable_instant` for validated instant navigation. Middleware is configured as `src/proxy.ts` (the Next 16 rename).
