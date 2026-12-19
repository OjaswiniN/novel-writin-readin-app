ALTER TABLE chapter_revisions ADD COLUMN rich_document JSONB;
ALTER TABLE chapter_revisions ADD CONSTRAINT chapter_rich_document_object CHECK(rich_document IS NULL OR jsonb_typeof(rich_document)='object');

CREATE TABLE book_media (
 id UUID PRIMARY KEY,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 mime_type VARCHAR(15) NOT NULL CHECK(mime_type IN ('image/png','image/jpeg','image/gif')),
 bytes BYTEA NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 2097152),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 4096),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 4096),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(book_id,id)
);
CREATE INDEX book_media_book_idx ON book_media(book_id,id);
CREATE TABLE chapter_revision_media (
 book_id UUID NOT NULL,
 chapter_id UUID NOT NULL,
 revision INTEGER NOT NULL,
 media_id UUID NOT NULL,
 PRIMARY KEY(chapter_id,revision,media_id),
 FOREIGN KEY(book_id,chapter_id) REFERENCES chapters(book_id,id) ON DELETE CASCADE,
 FOREIGN KEY(chapter_id,revision) REFERENCES chapter_revisions(chapter_id,revision) ON DELETE CASCADE,
 FOREIGN KEY(book_id,media_id) REFERENCES book_media(book_id,id) ON DELETE NO ACTION
);
CREATE INDEX chapter_revision_media_asset_idx ON chapter_revision_media(book_id,media_id);
CREATE TABLE book_covers (
 book_id UUID PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
 media_id UUID NOT NULL,
 FOREIGN KEY(book_id,media_id) REFERENCES book_media(book_id,id) ON DELETE NO ACTION
);
