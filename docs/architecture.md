# Wrivo web and mobile

The Expo app shares navigation, reader components, theme and catalog types across web, iOS and Android. Reader and writer navigation stays at the bottom. Labels move beside icons at 700 CSS pixels. Search lives in Explore at all widths. Horizontal shelves keep covers legible on phones.

[Desktop](desktop.jpg) · [Tablet](tablet.jpg) · [Phone](phone.jpg)

[Account creation](signup.png) · [Chapter editor](studio.png)

## Run and test

Use Node 24. Run the commands below from the repository root. Use a persistent directory outside dist for DB_PATH. The server defaults to catalog.sqlite in the working directory.

```sh
npm ci --legacy-peer-deps
npm run typecheck
node --test tests/studio.test.mjs
npm run build:web
npm run serve
```

Open http://127.0.0.1:3000. The same server serves the web client and JSON API. In a second terminal, run the browser journey against an empty disposable database only. It creates accounts and publishes a test manuscript.

```sh
# Use DB_PATH=:memory: npm run serve instead of the final command above for testing
pip install playwright
playwright install chromium
python tests/journey.py 3000
```

The web workflow builds and runs these checks and uploads the release. For the release artifact run npm ci --legacy-peer-deps before npm run serve. For a container, export the web client first, then build with `docker build -t wrivo .` and run `docker run -p 127.0.0.1:3000:3000 -v wrivo-data:/data wrivo`. Use one API process per database and terminate HTTPS at a trusted proxy. There is no automatic deployment to a public host.

## Account access

Guests can preview and read public chapters. Saving, syncing, opening a personal shelf or publishing needs an account. Sign in from Profile, Library, Write, or a story’s save action. A normal account has a unique username and an 8–256 character password. The strength estimate is advisory. The server stores salted scrypt hashes. Session tokens are held in memory, expire after 24 hours and are revoked on successful sign-out. Reloading requires another login. Username recovery and password reset are not implemented.

### Enable Google

1. Create a web OAuth client in Google Cloud with the web origin listed under authorized JavaScript origins. Configure branding, audience and test users as applicable.
2. Use that same web client ID for EXPO_PUBLIC_GOOGLE_CLIENT_ID during Expo export and GOOGLE_CLIENT_ID on the running API. CI takes the public value from repository variable GOOGLE_CLIENT_ID. Build dist with EXPO_PUBLIC_GOOGLE_CLIENT_ID before packaging it in Docker. Pass -e GOOGLE_CLIENT_ID at runtime. No client secret belongs in the app.
3. For iOS, register the final bundle ID, set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID and GOOGLE_IOS_URL_SCHEME to the iOS client ID and its reversed scheme respectively. Register the Android package and signing SHA-1 for each distribution channel. Configure matching Expo bundle and package identifiers before building. Use native development builds with EXPO_PUBLIC_API_URL pointing to the HTTPS server. Expo Go lacks the Google native module.
4. Verify first login creates an account and subsequent logins return to the same library. The server verifies the Google ID token and keys the account by Google subject. Google identities and username accounts are separate. Google authentication does not grant Drive access.

## Data boundaries

Writer Studio saves private revisions after 2.2 seconds of inactivity. Wait for the save status before leaving. History can restore a previous version as a new draft. Publishing requires confirmation, updates a public revision pointer and leaves subsequent edits private. Unpublishing removes the story from new catalog requests. Copies already delivered to readers cannot be recalled. Conflicts reject stale writes. Export text before discarding unsaved edits. Requests are capped at 1 MB. Revisions accumulate in SQLite.

Reading progress is stored at page boundaries on the server for signed-in readers. Reading lists, notes, profile customizations and the Local drafts tab use device storage. Local drafts are not encrypted. Pre-account device drafts can be opened from that device. The PDF viewer uses the browser's PDF support and a temporary local URL. Word, Markdown and TXT import appends plain text after confirmation. Samples appear only when there are no catalog stories.

Before a public launch, provide backups and restore drills, HTTPS, operational quotas, abuse controls, password recovery, legal and privacy review, real-device testing and monitoring. SQLite requires a persistent volume. The public feed currently returns full chapter text, so it must contain only free content. Payments, premium access enforcement, messaging, Google Drive sync and dedicated native document viewers remain future work.

## Home promotion

Slide one features a story by default. For a paid book placement, agree on the campaign and price with the author or publisher first. Set EXPO_PUBLIC_SPONSOR_NAME and EXPO_PUBLIC_SPONSOR_BOOK_ID (the public- prefixed ID from the catalog) at build time, then rebuild. A matching published book displays a Sponsored label with the sponsor name and opens its preview. Remove both values and rebuild at the end of the campaign. No tracking, billing, third-party ads or automatic income are enabled.

Slides advance every 8.5 seconds. Reduced-motion users can advance manually. Search and tags are in Explore. View all opens the full discovery list.

## Document editing

[Wide layout](studio.png) · [Phone web layout](studio-phone.png)

At 880 pixels and up, the studio shows a chapter outline and a focus toggle. Smaller screens use a collapsible chapter list. In phone browsers, tap Aa to change the chapter font, size and line spacing, then tap the checkmark to return to the formatting strip. Swipe the strip for more tools. Native text fields have chapter typography controls. Selection formatting and Word export currently require a browser.

The editor stores plain chapter text and a list of formatted ranges. Offsets are UTF-16 indices. The terminal newline carries paragraph attributes and is implicit in plain text. The server validates the supported attributes, range bounds and ordering before saving. The reader renders styled text while retaining the reader’s preferred display size. DOCX export uses the selected chapter typography and inline formatting. Import still extracts plain text. Available fonts in Word depend on the device.

## Public web entry

Run `npm run build:web` to export Expo and assemble the public site. Serve the resulting dist directory at the origin root. The static homepage at / links to /app.html for guest reading. The mode query parameter selects login, signup, write or library. Successful authentication replaces the account URL with /app.html. Native clients keep their existing navigation. Subscription copy describes future plans only.
