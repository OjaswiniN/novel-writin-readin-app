CREATE TABLE reader_library (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,book_id)
);
CREATE INDEX reader_library_time_idx ON reader_library(account_id,added_at DESC,book_id);

CREATE TABLE reading_lists (
 id UUID PRIMARY KEY,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 name VARCHAR(80) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(account_id,name)
);
CREATE INDEX reading_lists_owner_idx ON reading_lists(account_id,id);
CREATE TABLE reading_list_books (
 list_id UUID NOT NULL REFERENCES reading_lists(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(list_id,book_id)
);

ALTER TABLE chapters ADD CONSTRAINT chapters_book_id_unique UNIQUE(book_id,id);
CREATE TABLE reading_progress (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 chapter_id UUID NOT NULL,
 chapter_revision INTEGER NOT NULL,
 position INTEGER NOT NULL CHECK(position>=0),
 version BIGINT NOT NULL CHECK(version>0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,book_id),
 FOREIGN KEY(book_id,chapter_id) REFERENCES chapters(book_id,id) ON DELETE CASCADE,
 FOREIGN KEY(chapter_id,chapter_revision) REFERENCES chapter_revisions(chapter_id,revision)
);
CREATE INDEX reading_progress_recent_idx ON reading_progress(account_id,updated_at DESC,book_id);

CREATE TABLE reading_annotations (
 id UUID PRIMARY KEY,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 chapter_id UUID NOT NULL,
 chapter_revision INTEGER NOT NULL,
 kind VARCHAR(9) NOT NULL CHECK(kind IN ('bookmark','highlight')),
 start_offset INTEGER NOT NULL CHECK(start_offset>=0),
 end_offset INTEGER NOT NULL CHECK(end_offset>=start_offset),
 note VARCHAR(2000) NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK((kind='bookmark' AND start_offset=end_offset) OR (kind='highlight' AND end_offset>start_offset)),
 FOREIGN KEY(book_id,chapter_id) REFERENCES chapters(book_id,id) ON DELETE CASCADE,
 FOREIGN KEY(chapter_id,chapter_revision) REFERENCES chapter_revisions(chapter_id,revision)
);
CREATE INDEX reading_annotations_owner_idx ON reading_annotations(account_id,book_id,id);
CREATE TABLE offline_books (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,book_id)
);
