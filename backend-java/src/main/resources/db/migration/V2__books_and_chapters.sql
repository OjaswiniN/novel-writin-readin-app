CREATE TABLE books (
 id UUID PRIMARY KEY,
 author_id UUID NOT NULL,
 author_role VARCHAR(6) NOT NULL DEFAULT 'writer' CHECK (author_role='writer'),
 title VARCHAR(200) NOT NULL,
 description VARCHAR(4000) NOT NULL DEFAULT '',
 language VARCHAR(35) NOT NULL DEFAULT 'en',
 status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 published_at TIMESTAMPTZ,
 FOREIGN KEY (author_id,author_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX books_author_idx ON books(author_id,id);
CREATE INDEX books_published_idx ON books(id) WHERE status='published';

CREATE TABLE chapters (
 id UUID PRIMARY KEY,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 ordinal INTEGER NOT NULL CHECK (ordinal > 0),
 draft_revision INTEGER NOT NULL CHECK (draft_revision > 0),
 published_revision INTEGER,
 UNIQUE (book_id,ordinal)
);
CREATE TABLE chapter_revisions (
 chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK (revision > 0),
 title VARCHAR(200) NOT NULL,
 body TEXT NOT NULL CHECK (char_length(body) <= 200000),
 saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (chapter_id,revision)
);
ALTER TABLE chapters ADD CONSTRAINT chapters_draft_fk
 FOREIGN KEY (id,draft_revision) REFERENCES chapter_revisions(chapter_id,revision) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE chapters ADD CONSTRAINT chapters_published_fk
 FOREIGN KEY (id,published_revision) REFERENCES chapter_revisions(chapter_id,revision);
