# Publishing API (v1)

All routes use the shared account bearer token. Writer operations require ownership; book creation requires a writer profile. They return 404 for a book owned by someone else. Reader routes expose only explicitly published books and chapter snapshots.

## Writer

| Method | Route (prefix /api/v1) | Body |
| --- | --- | --- |
| POST | /writer/books | title, description, language |
| GET | /writer/books | Query: after (UUID), limit (1–100) |
| GET | /writer/books/{bookId} | |
| PUT | /writer/books/{bookId} | title, description, language |
| POST | /writer/books/{bookId}/chapters | title, body |
| GET | /writer/books/{bookId}/chapters | |
| GET | /writer/books/{bookId}/chapters/{chapterId}/draft | |
| PUT | /writer/books/{bookId}/chapters/{chapterId}/draft | expectedRevision, title, body |
| GET | /writer/books/{bookId}/chapters/{chapterId}/revisions | Query: before (revision), limit (1–100) |
| GET | /writer/books/{bookId}/chapters/{chapterId}/revisions/{number} | |
| POST | /writer/books/{bookId}/chapters/{chapterId}/publish | expectedRevision |
| POST | /writer/books/{bookId}/publish | |
| POST | /writer/books/{bookId}/unpublish | |

A new chapter starts at revision 1. On autosave, pass the revision returned by the last successful save. A stale revision returns 409: retrieve the current draft and preserve/merge the local changes before retrying. An unchanged draft does not create a new revision. To restore historical content, retrieve a revision and save it as a new draft using the **current** expected revision.

Publish a chapter to select a live snapshot; publish the book to make selected chapters visible. Editing the draft never changes that snapshot. Publishing an empty chapter is rejected. Unpublishing a book hides all its chapters but retains drafts and selected snapshots. Book metadata edits require the book to be unpublished.

## Reader

- GET /api/v1/reader/books?limit=30 (optional after UUID)
- GET /api/v1/reader/books/{bookId}
- GET /api/v1/reader/books/{bookId}/chapters
- GET /api/v1/reader/books/{bookId}/chapters/{chapterId}

## Current scope

Text body (max 200,000 characters) only. Clients must render it as text, not raw HTML. Maximum 1,000 chapters per book; autosave retention policy, rich document format, media uploads, chapter reordering/deletion, search, offline sync and paid entitlements are future work. All published books are free in this phase. No payments or subscription changes. UUID pagination is stable but not a chronological feed. Production launch requires additional security and capacity testing.
