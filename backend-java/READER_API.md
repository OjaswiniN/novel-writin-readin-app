# Reader APIs

All paths below start with `/api/v1/reader` and require the shared account bearer token.
Library, lists, progress, history, annotations, and offline selections are private to that account. No public profile API exposes them.

| Method | Path | Body / query |
|---|---|---|
| GET | /library | after UUID, limit (1–100) |
| PUT / DELETE | /library/{bookId} | |
| GET / POST | /lists | GET after UUID, limit; POST name |
| PUT / DELETE | /lists/{listId} | PUT name |
| GET | /lists/{listId}/books | after UUID, limit |
| PUT / DELETE | /lists/{listId}/books/{bookId} | |
| GET / PUT | /progress/{bookId} | PUT chapterId, chapterRevision, position, expectedVersion |
| GET | /history | before timestamp + beforeBook UUID, limit |
| DELETE | /history/{bookId} | |
| DELETE | /history | clears all progress/history |
| GET / POST | /books/{bookId}/annotations | GET after UUID, limit; POST chapterId, chapterRevision, kind, startOffset, endOffset, note |
| DELETE | /annotations/{annotationId} | |
| GET | /offline | returns limit and selected books |
| PUT / DELETE | /offline/{bookId} | |

- Removing a book from the library does not erase its history, annotations, list memberships, or offline selection. These can be removed independently.
- History tracks the latest recorded reading position per book, even if that book was never saved. The reading client must send progress when viewing a chapter. History deletion also removes its resume position.
- The first progress write uses expectedVersion 0. Subsequent writes use the version from the previous response. On HTTP 409, fetch the latest progress and reconcile.
- Progress and annotation offsets are Unicode code-point positions in a specific published chapter revision, not percentages or UTF-16 indices. A bookmark has equal start/end offsets. A highlight has end greater than start.
- Reading lists and notes are private. Unpublished books are marked unavailable in library/list/queue responses; their titles are suppressed.
- Offline queue quota defaults to 3 books per account, adjustable via TALEO_READER_OFFLINE_LIMIT. No PDF or subscription entitlements are provided by this API. Books must be published. The queue is not a device cache: browser caching, automatic queueing, synchronization on reconnect, revocation behavior and real offline reading are still frontend work.
- Limits in this phase: 50 custom lists per account and paginated collections. Production abuse controls, retention policy and load testing remain pending.
