# The Mystical Universe — iOS

A native **SwiftUI** app for The Mystical Universe, talking to the
**same Supabase backend** as the web app (`../`). This is the iOS port — the
web project under the repo root remains the source of truth for the database
schema (`../supabase/migrations`).

## Status — full feature parity with the web app

- **Auth** — email/password sign-in & sign-up (username + display name → the
  same `handle_new_user` trigger the web uses), persisted sessions.
- **Home** — featured rail, "trending this week" (`trending_articles` RPC),
  latest grid; quick access to Messages.
- **Article reader** — hero, byline (→ author), review box, Markdown body,
  tags (→ tag feed), **5-emoji reactions**, **bookmark**, and **threaded
  comments** with upvotes + @mention notifications; records a view.
- **Explore** — title grid, categories, full-text search, and a browse hub
  (collections, lists, leaderboard, watch parties).
- **Title detail** — backdrop/poster, TMDB metadata, **community rating**,
  **watched** + **watchlist**, and related coverage.
- **Feed** — Latest + **Following** streams, posts with likes, **polls**,
  **reposts**, attached titles, composer (text + polls), reply threads;
  per-post menu: save, repost, report, mute, block.
- **Social graph** — follow/unfollow users, categories, titles, tags; public
  **author profiles** with Follow + Message.
- **Lists** — browse public + your lists, list detail, create, add/remove titles.
- **Leaderboard** — top members by spotlight.
- **Collections** — index + per-collection article lists.
- **Messaging** — DM inbox, 1:1 threads, send, read marks.
- **Watch parties** — upcoming list, room with RSVP, attendees, and chat; host
  a party.
- **Alerts** — notifications inbox with mark-all-read.
- **Profile + account hub** — your identity/stats, posts & articles, plus
  **Settings** (edit profile, avatar/banner upload), **Studio**, Saved,
  Watchlist, Wrapped, Sign out.
- **Studio CMS** — your articles (drafts + live), **Write/Edit** composer
  (article/review/list, category, score), publish/unpublish, soft-delete,
  inline **analytics**, and a staff **moderation** queue.
- **Wrapped** — a year-in-review stats screen.

Depth now matches the web: **rich + themed article rendering** (tables, code,
callouts, spoilers, images, YouTube embeds, drop caps, accent/font, reading
progress, share); **rich post composer** (image upload, link unfurl, attach
title/article, quote, scheduled posts, reply scope, polls); **comment**
edit/delete/report/sort + tappable @/#; **post** edit/delete/pin + link/article
cards + title discussion; **Studio CRUD** (titles, collections, media library,
SEO, scheduling, revisions); **multi-entity search**; **realtime** DMs, party
chat, and a live notifications badge; notification tap-through;
followers/following/who-to-follow; category/tag follow; saved posts; newsletter;
editable links; image zoom.

**Server-backed (now in the app via thin web endpoints):** TMDB search/import,
GIF picker, YouTube import, AI editor assist, and push notifications. The
secrets stay on the server; the app calls `/api/m/*` with its Supabase token.
See **SERVER_FEATURES.md** for the one-time setup (env vars, the
`0022_device_tokens` migration, and the Supabase webhook for push). Push
delivery additionally requires a paid Apple Developer account + an APNs key.

**Full feature parity is now complete.**

## Requirements

- **Xcode 16+** (full Xcode, not just Command Line Tools) with the iOS 17 SDK.
  Install from the Mac App Store, then run `sudo xcode-select -s
  /Applications/Xcode.app` and `sudo xcodebuild -license accept`.
- **XcodeGen** (`brew install xcodegen`) — the project is generated from
  `project.yml` so it stays diff-friendly and the `.xcodeproj` is gitignored.

## Setup

```bash
cd ios

# 1. Configure Supabase creds (mirrors the web .env.local NEXT_PUBLIC_* vars).
#    A real Secrets.xcconfig is generated for you locally; if it's missing:
cp Secrets.xcconfig.example Secrets.xcconfig   # then fill in URL + anon key

# 2. Generate the Xcode project and resolve packages.
xcodegen generate

# 3. Open and run (⌘R) on an iOS 17 simulator.
open MysticalUniverse.xcodeproj
```

The Supabase **anon** key is the public client key (safe to ship in an app
binary, exactly like `NEXT_PUBLIC_SUPABASE_ANON_KEY` on the web). The
`service_role` key must never go in this app.

## Architecture

| Concern | Where |
| --- | --- |
| Supabase config | `MysticalUniverse/Config/Config.swift` ← `Secrets.xcconfig` → Info.plist |
| Supabase client | `MysticalUniverse/Services/SupabaseProvider.swift` |
| Auth + session | `MysticalUniverse/Services/AuthStore.swift` (`@Observable`) |
| Content reads | `MysticalUniverse/Services/ContentService.swift` (mirrors `queries.ts`) |
| Social reads/writes | `MysticalUniverse/Services/FeedService.swift` |
| Models | `MysticalUniverse/Models/*` (Codable, snake_case `CodingKeys`) |
| Design system | `MysticalUniverse/Theme/Theme.swift` (ported from `globals.css`) |
| Screens | `MysticalUniverse/Views/*` |

RLS on the backend enforces the same authorization as the web app, so the iOS
client only ever uses the anon key + the user's session.

## Regenerating after adding files

XcodeGen picks up new files under `MysticalUniverse/` automatically — just re-run
`xcodegen generate` (or use a build phase / leave the project open and Xcode
will see new files since sources are folder-referenced).
