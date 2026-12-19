# Wrivo web and mobile

The Expo app shares navigation, reader components, theme and catalog types across web, iOS and Android. Web switches to top tabs at 900 CSS pixels. Home moves search into the header at 800 pixels. Horizontal shelves keep covers legible on phones.

[Desktop](desktop.jpg) · [Tablet](tablet.jpg) · [Phone](phone.jpg)

## Run the web release

Use Node 24. Run `npm ci --legacy-peer-deps`, `npm run typecheck`, `npm run build:web`, then `npm run serve`. Open http://127.0.0.1:3000. The workflow artifact already contains the built client and dependency-free server. Run `node server/index.mjs` from the artifact root.

The server defaults to loopback. Configure HOST and PORT for a reverse proxy and DB_PATH for a persistent SQLite volume outside dist. The server creates the schema on first start. GET /api/stories returns up to 100 published stories in chronological order. Publication times use Unix seconds. Null and future timestamps are excluded. Set EXPO_PUBLIC_API_URL to the API origin for native builds. The web client uses the same origin by default.

## Data boundaries and rollout

The public feed is read-only. Local writer books, profile, preferences and reading history remain in AsyncStorage on each device. Discovery combines public and local published stories. When both are empty, it uses six fictional samples. Static web hosting can display the local experience without the API.

GitHub Actions checks types, exports web, smoke-tests the server and packages a release artifact. Production deployment needs a hosting target, TLS, backups and environment configuration. Before enabling remote publishing, add authentication, server-enforced ownership, separate private drafts and per-user library records, then test migration and conflict handling. Never infer ownership from a display name.

Verify browser releases on Edge and Chrome for Windows, Safari on macOS and iPadOS, and mobile Safari and Chrome. Native releases need separate iOS and Android builds and device tests.
