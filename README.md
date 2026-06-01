# The Mystical Universe

A ScreenRant-style editorial site for the [**The Mystical Universe**](https://www.youtube.com/@themysticaluniverse9493) YouTube channel — long-form features, explainers, and deep dives, with a built-in CMS and YouTube import.

Built with **Next.js 16** (App Router, Cache Components) and **Supabase** (Postgres, Auth, Storage).

## Features

- **Public magazine site** — featured rail, latest grid, category rails, article reader, category/tag/author pages, search. Cached content with instant client navigation.
- **Reader accounts** — sign up, comment (threaded), and bookmark/save articles.
- **Studio CMS** — authors/admins write Markdown articles, set hero images, feature on the homepage, publish/unpublish.
- **YouTube import** — pull recent uploads from the channel's public RSS feed into draft articles (title, description, thumbnail, embedded player). **No API key required.**
- **Roles & RLS** — `reader` / `author` / `admin`, enforced by Postgres Row Level Security.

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
Open the Supabase **SQL Editor**, paste the contents of `supabase/migrations/0001_init.sql`, and run it. (Or `supabase db push` if you use the CLI.) This creates all tables, RLS policies, the auto-profile trigger, and the `media` storage bucket.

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
