# Social interaction API

Base `/api/v1/social/{role}` with reader or writer profile. All operations require account authentication and existing profile (except award catalog). Numeric IDs for shared accounts are not exposed.

| Method | Path | Body / query |
|---|---|---|
| PUT / DELETE | /follows/{targetRole}/{handle} | Follow/unfollow |
| GET | /profiles/{targetRole}/{handle}/follow-stats | Counts and own follow status |
| GET | /following | afterRole + afterHandle, limit |
| GET / POST | /books/{bookId}/chapters/{chapterId}/comments | GET parentId optional, before + beforeId, limit; POST chapterRevision, body, anonymous, optional parentId OR startOffset/endOffset |
| DELETE | /comments/{id} | Soft delete own comment or moderate owned book as writer |
| PUT / DELETE | /comments/{id}/like | Like/unlike |
| GET | /awards | Five free award types |
| GET | /comments/{id}/awards | Count per award and own selection |
| PUT / DELETE | /comments/{id}/awards/{award} | Give/remove award |
| GET / PUT / DELETE | /books/{bookId}/chapters/{chapterId}/vote | PUT anonymous (boolean) |

- Follow relationships are mode-specific. The same account cannot follow itself under another role.
- Comment feeds are scoped to the currently published chapter revision. Inline ranges use Unicode code-point offsets. Older revision comments are retained but aren't shown in the current feed; a future UI may expose version history.
- A reply references a parent in the same chapter revision. Deleted comments are tombstones so replies are preserved. Body and author details are suppressed in the response.
- Anonymous comments omit author role, handle and display name in public responses; the backend retains the owner for abuse handling. Only the owning profile's response contains mine=true. No public voter roster exists currently; anonymous flag is stored and only returned to the active voter.
- One vote and one like per account on each target, regardless of mode. One award of each type per account per comment. Self-awards are rejected. Free types: heart, spark, ink, applause, gem. Paid awards and subscription entitlements are not active.
- Comment bodies must render as plain text, never injected as raw HTML.
- Group chat, push/email notifications, privacy preferences, blocking, abuse reports, rate limits, public follower directory and frontend integration remain separate work.
