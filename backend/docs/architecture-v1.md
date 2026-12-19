# taleo. Backend architecture v1
Status: proposed design, not implemented schema. Existing V1 accounts migration remains authoritative until reviewed.
## Architecture
Java 21, Spring Boot modular monolith, PostgreSQL, Flyway, REST /api/v1, WebSocket, private object storage. Redis optional for presence and caching; PostgreSQL full-text search and transactional outbox initially. One account for reader/writer; admin authorization independent. Feature packages own their data and expose service interfaces; no cross-module repository access. Web sessions use secure HttpOnly cookies and CSRF protection; native clients use short-lived access and rotated refresh tokens. Exact identity provider and hosting remain undecided.
## Logical data model
All IDs UUID unless noted; timestamps timestamptz; foreign keys and uniqueness enforced; indexes on foreign keys and cursor ordering. Tables below are proposed, not migrations.
| Domain | Tables |
|---|---|
| Identity | accounts, user_profiles, account_privacy, auth_sessions, auth_identities, verification_tokens, roles, account_roles, follows, blocks |
| Writing | books, genres, book_genres, tags, book_tags, chapters, chapter_drafts, chapter_versions, chapter_releases, book_releases, notebooks, notebook_entries, publishing_jobs, book_licenses, media_assets |
| Reading | reading_progress, reading_history, library_collections, library_items, bookmarks, highlight_collections, highlights, saved_vocabulary, reader_preferences, recommendation_feedback, comments, comment_reactions, translations |
| Community | conversations, conversation_members, direct_pairs, message_requests, messages, message_attachments, message_reactions, message_read_positions, groups, group_invitations, group_join_requests, group_pins, group_polls, poll_options, poll_votes, profile_group_visibility |
| Analytics | writing_sessions, writing_events, daily_writing_stats, writing_goals, reading_events, book_daily_stats, chapter_daily_stats |
| Notifications | notifications, notification_preferences, device_tokens |
| Commerce | plans, plan_entitlements, subscriptions, payment_transactions, invoices, payment_webhook_events, royalty_ledger, payouts, export_jobs |
| Operations | reports, moderation_actions, account_restrictions, outbox_events, background_jobs, audit_logs |
## Core relationships and invariants
- accounts 1:N books; books 1:N chapters; chapters 1:1 chapter_drafts and 1:N immutable chapter_versions and chapter_releases. Draft has revision bigint for optimistic concurrency. Chapter ordering unique per book, changed transactionally. Published metadata separate from draft metadata. Published book releases reference explicit chapter releases; readers cannot fetch drafts.
- chapter_drafts content JSONB with schema version, word count and revision. Validate allowed node types and URLs server-side; max 20,000 words, 30 images/GIFs, 10 MB image/15 MB GIF. No required prologue. Media references asset IDs, not embedded data URLs. Verify ownership and scan uploads before publication.
- accounts N:M books through library_items; reading_progress unique(account_id,book_id); history always private. Highlights reference immutable chapter_release_id and validated text offsets. Collection visibility private by default.
- conversations type DIRECT or GROUP; conversation_members unique(conversation_id,account_id). direct_pairs canonical sorted account IDs unique. groups conversation_id unique; visibility PUBLIC or PRIVATE; owner is active member. Roles OWNER ADMIN MODERATOR MEMBER. Public groups searchable; public join immediate unless approval required. Private groups absent from public search/profile and join only via authorized invitation. Invite tokens hashed, expiring, revocable, usage-limited. Profile listing requires public group plus member opt-in. Check membership for every message read/write and subscription. Block rules apply to DMs. Message sender derived from authenticated principal; client message ID unique per sender/conversation for retries. Cursor pagination by timestamp/id or sequence. Read position monotonic.
- writing_events idempotent event ID, account/book/chapter, timestamp, net words added and active duration; exclude imports/restores from streak metrics; aggregate by account timezone. No fabricated activity. Reader analytics aggregate without exposing private reading identity.
- notification recipient derived server-side; outbox inserted in same transaction as domain event; worker retries with deduplication. Scheduled publishing locks job and validates current permissions.
- payment webhooks verify signatures and deduplicate provider event IDs. Entitlements enforced server-side. TXT free; DOCX/PDF premium. Other pricing and royalties TBD.
## API contracts (proposed)
| Method | Path | Authorization |
|---|---|---|
| POST | /api/v1/auth/register | anonymous, rate limited |
| POST | /api/v1/auth/login | anonymous, rate limited |
| POST | /api/v1/auth/logout | session |
| GET/PATCH | /api/v1/me | self |
| GET | /api/v1/profiles/{username} | visibility-filtered |
| GET | /api/v1/profiles/{username}/groups | public opted-in memberships only |
| POST | /api/v1/books | authenticated |
| PATCH | /api/v1/books/{id} | owner |
| POST | /api/v1/books/{id}/chapters | owner |
| PUT | /api/v1/chapters/{id}/draft | owner, If-Match revision |
| POST | /api/v1/chapters/{id}/publish | owner |
| GET | /api/v1/books/{id}/releases | published visibility |
| PUT | /api/v1/me/reading-progress/{bookId} | self |
| POST | /api/v1/conversations/direct | DM policy and blocks |
| GET/POST | /api/v1/conversations/{id}/messages | active member, send permission |
| POST | /api/v1/groups | authenticated |
| GET | /api/v1/groups | public discovery |
| POST | /api/v1/groups/{id}/join | public or valid invitation |
| POST | /api/v1/groups/{id}/invitations | authorized member |
| POST | /api/v1/groups/{id}/join-requests/{requestId}/approve | admin |
| GET | /api/v1/me/notifications | self |
| GET | /api/v1/me/writing-analytics | self |
| POST | /api/v1/media/uploads | authenticated, quota |
WebSocket authenticated handshake, per-user event destinations, membership checked on subscription and delivery; REST message persistence before broadcast. Never trust client-supplied sender or role. Errors use Problem Details; 409/412 on revision conflict, 429 on rate limits; opaque cursor pagination.
## Implementation order
1. Verify existing foundation CI and add PostgreSQL integration tests.
2. Identity, authentication, privacy and social relationships.
3. Books, chapters, draft concurrency, notebook, media.
4. Publishing, reader, library, highlights.
5. Messaging, groups, notifications.
6. Analytics, search, translation.
7. Entitlements, payments, moderation, operations.
## Acceptance gates
Integration tests against PostgreSQL, authorization matrix (cross-account draft reads, private group discovery, blocked DM, revoked membership), migration validation, concurrency and retry tests, upload validation, backups and restore drill. No production release before authentication and authorization tests. Hosting, retention, legal policies, payment provider, group size limits and detailed column definitions for later modules remain open.
