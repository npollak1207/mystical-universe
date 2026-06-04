# Shipping to App Store Connect

The project is archive-ready: app icon, version (1.0/build 1), bundle id
`com.mysticaluniverse.app`, and `ITSAppUsesNonExemptEncryption=false` are set,
and a Release archive builds clean.

## You must do these first (account-gated — can't be automated)

1. **Paid Apple Developer Program** membership ($99/yr) on your Apple ID.
2. **Set your Team ID**: put your 10-char Team ID in `ios/Secrets.xcconfig`:
   ```
   DEVELOPMENT_TEAM = XXXXXXXXXX
   ```
   then `cd ios && xcodegen generate`.
3. **Point the app at your deployed backend.** `API_BASE_URL` in `Secrets.xcconfig`
   is `http://localhost:3000`, which only works in the simulator with `npm run dev`.
   Deploy the web app (Vercel) and set:
   ```
   API_BASE_URL = https:/$()/your-deployed-site.com
   ```
   (Keep the `$()` escape.) Without this, TMDB/GIF/AI/push won't work in the
   shipped app — though core Supabase features (auth, feed, articles, etc.) will,
   since the app talks to Supabase directly.
4. **Create the app record** in App Store Connect → My Apps → + → New App, using
   bundle id `com.mysticaluniverse.app`.

## Option A — Xcode (simplest)

```bash
cd ios && xcodegen generate && open MysticalUniverse.xcodeproj
```
In Xcode: select the **MysticalUniverse** target → Signing & Capabilities →
check **Automatically manage signing** and pick your Team. Then
**Product → Destination → Any iOS Device**, **Product → Archive**, and in the
Organizer hit **Distribute App → App Store Connect → Upload**. Automatic signing
creates the distribution cert + provisioning profile (incl. the push entitlement)
for you.

## Option B — command line (App Store Connect API key)

Create an API key in App Store Connect → Users and Access → Integrations → keys
(save the `.p8`, Key ID, Issuer ID). Then:

```bash
cd ios
xcodegen generate

xcodebuild -project MysticalUniverse.xcodeproj -scheme MysticalUniverse \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath build/MU.xcarchive archive

# ExportOptions.plist: { method: app-store-connect, teamID: <TEAM>, signingStyle: automatic }
xcodebuild -exportArchive -archivePath build/MU.xcarchive \
  -exportPath build/export -exportOptionsPlist ExportOptions.plist

xcrun notarytool ... # not needed for App Store
xcrun altool --upload-app -f build/export/MysticalUniverse.ipa -t ios \
  --apiKey <KEY_ID> --apiIssuer <ISSUER_ID>
```

## Before submitting for review
- Replace the placeholder **MU** app icon with the real channel logo (drop a
  1024×1024 PNG over `Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png`).
- Fill ASC metadata: screenshots, description, keywords, support URL, privacy
  policy URL, and the **App Privacy** questionnaire (the app collects account
  data + user content via Supabase).
- If you're not using push at launch, you can remove the Push Notifications
  capability to simplify review; otherwise complete the APNs setup in
  `SERVER_FEATURES.md`.
