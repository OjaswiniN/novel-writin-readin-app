# Java frontend integration (development branch)

This branch combines the reader-profile UI baseline and the Java backend without rewriting the separate reader or latest writer feature branches.

## Run locally

1. Start PostgreSQL 17 with database/user taleo, set DB_PASSWORD (and DB_URL/DB_USER if needed).
2. In backend-java, run `mvn spring-boot:run` with Java 25. For a web dev server set TALEO_CORS_ALLOWED_ORIGINS to the exact frontend origin, for example http://localhost:8081. For a deployed site, route /api/v1 to Java on the same HTTPS origin.
3. Install frontend dependencies with npm ci --legacy-peer-deps. Run EXPO_PUBLIC_JAVA_API_URL=http://localhost:8080 npm run web (use the actual reachable API address on a native device). To use same-origin Java routing, set EXPO_PUBLIC_JAVA_API_URL to an empty string at build time.
4. Sign up with a 3–32 character username and a 12+ character password (max 72 UTF-8 bytes); log in again after reload. No credentials or bearer tokens are persisted in browser storage.

Without EXPO_PUBLIC_JAVA_API_URL, the original legacy/demo path remains available for existing preview tests. Live mode never falls back to sample books or sends its Java bearer token to legacy APIs. OAuth/Google sign-in is disabled in live mode until a Java implementation exists.

## Wired now

- Shared Java account signup, login, logout; reader/writer profile handle, display name and bio read/write by mode.
- Live published catalog and library save/remove. First 100 catalog/library/history results; pagination UI and library archive are outstanding.
- Chapter list and one-chapter-at-a-time reading. Resume uses server progress bound to source revision and code-point position; optimistic sync rejects stale versions.
- A separate Cloud drafts writer tab for plain-text book creation, chapter creation, explicit cloud save, chapter publish, book publish/unpublish. It does not replace the existing writer editor or auto-import local manuscripts. The backend protects rich drafts from plain-text overwrite.
- Configurable exact-origin CORS, integration branch Java CI and live Playwright smoke test.

## Still to connect

Latest feature/writing-studio rich editor, writer autosave, cloud import/export, media/cover rendering, search and recommendations, real comments/votes/awards, groups/DMs, notification inbox, all account/safety settings, translations, analytics, admin UI, offline download/caching. Some older UI widgets still use local preview data; they are not production integrated yet. Extra profile fields and reading appearance remain local, not cloud-synced. No sign-in persistence or production deployment. Neither payment/subscription nor international payout implementation is enabled.

The Java frontend CI journey starts a fresh Java/PostgreSQL service and verifies signup, library save, chapter navigation and saved progress through the browser. Existing legacy Web workflow remains in place.
