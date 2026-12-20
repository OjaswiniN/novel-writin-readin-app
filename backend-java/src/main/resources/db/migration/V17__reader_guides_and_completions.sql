-- A completion is an explicit finish position on the current published revision, not an inferred read.
CREATE TABLE reader_chapter_completions (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 chapter_id UUID NOT NULL,
 revision INTEGER NOT NULL,
 completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,chapter_id,revision),
 FOREIGN KEY(chapter_id,revision) REFERENCES chapter_revisions(chapter_id,revision) ON DELETE CASCADE
);
INSERT INTO reader_chapter_completions(account_id,chapter_id,revision,completed_at)
 SELECT p.account_id,p.chapter_id,p.chapter_revision,p.updated_at
 FROM reading_progress p JOIN chapters c ON c.id=p.chapter_id AND c.book_id=p.book_id
 JOIN chapter_revisions r ON r.chapter_id=c.id AND r.revision=c.published_revision
 WHERE p.chapter_revision=r.revision AND p.position=char_length(r.body)
 ON CONFLICT DO NOTHING;
CREATE TABLE chapter_reader_guides (
 chapter_id UUID NOT NULL,
 revision INTEGER NOT NULL,
 recap VARCHAR(2000) NOT NULL DEFAULT '',
 PRIMARY KEY(chapter_id,revision),
 FOREIGN KEY(chapter_id,revision) REFERENCES chapter_revisions(chapter_id,revision) ON DELETE CASCADE
);
CREATE TABLE chapter_guide_characters (
 chapter_id UUID NOT NULL,
 revision INTEGER NOT NULL,
 name VARCHAR(100) NOT NULL,
 details VARCHAR(1000) NOT NULL,
 PRIMARY KEY(chapter_id,revision,name),
 FOREIGN KEY(chapter_id,revision) REFERENCES chapter_reader_guides(chapter_id,revision) ON DELETE CASCADE
);
