# Server-backed iOS features — setup

These iOS features call thin endpoints in the **web app** (which holds the
secrets), so they work without shipping any keys in the app binary. The app
reaches them at `API_BASE_URL` (set in `ios/Secrets.xcconfig`; defaults to
`http://localhost:3000` for `npm run dev`).

## Endpoints added (web, `src/app/api/`)

| Endpoint | Feature | Auth |
| --- | --- | --- |
| `GET  /api/m/tmdb/search` | TMDB search/browse (composer + Studio) | Bearer (signed-in) |
| `POST /api/m/tmdb/import` | Import a TMDB title | Bearer (staff) |
| `GET  /api/m/gifs` | GIF search (composer) | Bearer |
| `POST /api/m/youtube-import` | Import channel uploads as drafts | Bearer (staff) |
| `POST /api/m/ai` | Editor AI assist | Bearer |
| `POST /api/m/push/register` | Store an APNs device token | Bearer |
| `POST /api/push/notify-hook` | Send a push when a notification is created | `x-push-secret` |

All `/api/m/*` routes authenticate the **app's Supabase access token**
(`Authorization: Bearer …`) via `src/lib/api-auth.ts`. They reuse the existing
TMDB / GIF / YouTube / AI server logic — no secret ever leaves the server.

These need the keys you already have in `.env.local`
(`TMDB_READ_TOKEN`, `KLIPY_API_KEY`/`GIPHY_API_KEY`/`TENOR_API_KEY`,
`ANTHROPIC_API_KEY`, `YOUTUBE_CHANNEL_ID`). Nothing else to do — run the web app
and the iOS Studio/composer features light up.

## Push notifications — one-time setup (requires a paid Apple Developer account)

The plumbing is built; delivery needs **your** Apple credentials, which only you
can create:

1. **Run the migration** `supabase/migrations/0022_device_tokens.sql` (adds the
   `device_tokens` table the app writes to and the sender reads).

2. **Create an APNs key**: Apple Developer → Certificates, IDs & Profiles →
   Keys → **+** → enable *Apple Push Notifications service (APNs)* → download the
   `AuthKey_XXXXXX.p8`. Note the **Key ID** and your **Team ID**.

3. **Set web env** (`.env.local` / Vercel):
   ```
   APNS_KEY="-----BEGIN PRIVATE KEY-----\n…contents of the .p8…\n-----END PRIVATE KEY-----"
   APNS_KEY_ID=XXXXXXXXXX
   APNS_TEAM_ID=XXXXXXXXXX
   APNS_BUNDLE_ID=com.mysticaluniverse.app
   APNS_ENV=sandbox          # "production" for App Store / TestFlight builds
   PUSH_HOOK_SECRET=<random string>
   ```

4. **Add a Supabase Database Webhook**: Dashboard → Database → Webhooks → Create.
   Table `notifications`, event **Insert**, type **HTTP POST**, URL
   `https://<your-site>/api/push/notify-hook`, with header
   `x-push-secret: <PUSH_HOOK_SECRET>`. This fires for notifications created by
   **both** the web and the iOS app.

5. **Xcode signing**: the project already declares the `aps-environment`
   entitlement and the `remote-notification` background mode. In Xcode, select a
   Team under Signing & Capabilities so the Push Notifications capability gets a
   provisioning profile. (The simulator shows the permission prompt and registers;
   real delivery requires a device + the steps above.)

The iOS side (`PushManager` + `AppDelegate`) requests permission after sign-in,
uploads the device token to `/api/m/push/register`, and removes it on sign-out.
