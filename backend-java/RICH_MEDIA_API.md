# Rich text and book media

All routes use the existing bearer token. Base /api/v1.

| Method | Path | Purpose |
|---|---|---|
| GET / PUT | /writer/books/{book}/chapters/{chapter}/rich-draft | Read or save rich draft (expectedRevision, title, document) |
| GET | /writer/books/{book}/chapters/{chapter}/rich-revisions/{revision} | Historical formatting |
| GET | /reader/books/{book}/chapters/{chapter}/rich | Published document |
| GET / POST | /writer/books/{book}/media | List or upload multipart field file |
| GET / DELETE | /writer/books/{book}/media/{id} | Own image or delete unreferenced asset |
| GET / PUT / DELETE | /writer/books/{book}/cover | Read/set/remove cover; PUT mediaId |
| GET | /reader/books/{book}/cover | Published cover |
| GET | /reader/books/{book}/chapters/{chapter}/media/{id} | Image referenced by selected published revision |

Document schema version 1 example:

```json
{
  "schemaVersion": 1,
  "blocks": [
    {
      "kind": "HEADING",
      "headingLevel": 1,
      "alignment": "CENTER",
      "spans": [{"text": "The beginning", "marks": ["BOLD"]}]
    },
    {
      "kind": "PARAGRAPH",
      "spans": [{"text": "Once upon a time...", "marks": ["ITALIC"]}]
    }
  ],
  "titleStyle": {"font":"SERIF","alignment":"CENTER","bold":true,"italic":false}
}
```

Kinds: PARAGRAPH, HEADING, QUOTE, BULLET, NUMBERED, IMAGE. IMAGE has empty spans plus assetId and optional alt. Optional top-level backgroundAssetId links to book media. Text marks: BOLD, ITALIC, UNDERLINE, STRIKE. Font options: SERIF, SANS, MONO, HANDWRITING. Alignment: LEFT, CENTER, RIGHT, JUSTIFY. Render document with trusted frontend components, never raw HTML. User-provided text is literal text.

Text projection joins blocks with a newline (image blocks contribute an empty string); Unicode code-point positions remain defined on that projection for comments/progress/highlights. Legacy text-only drafts are readable in rich format. Once a rich draft is saved, use rich-draft for future changes or 409 will prevent formatting loss. Same revision numbers, optimistic concurrency and existing publish endpoints apply. Publication currently requires nonblank text, not image-only chapters.

Media prototype stores PNG/JPEG/GIF in PostgreSQL, validates image headers and dimensions, ignores original filenames, caps files at 2 MiB, 40 images per book, 20 unique assets per revision, dimensions <=4096 per side and <=8 megapixels. Structured document <=1 MiB, text <=200,000 UTF-16 units. Referenced media cannot be deleted; no public media URL for drafts or unpublished selections. Fetch with bearer header then display via an object URL in the client. No raw SVG/HTML uploads. Covers require draft book for editing. Image validation is not antivirus scanning or complete file integrity validation.

This is a functional bounded development store, not the planned high-scale media architecture. S3/object storage, CDN, presigned uploads, content scanning, image optimization/transcoding, retention/cleanup, rich editor UI wiring and actual font rendering remain pending.
