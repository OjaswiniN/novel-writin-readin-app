CREATE TABLE book_translation_policy (
 book_id UUID PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
 allow_ai BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE chapter_translations (
 id UUID PRIMARY KEY,
 chapter_id UUID NOT NULL,
 source_revision INTEGER NOT NULL,
 target_language VARCHAR(35) NOT NULL,
 origin VARCHAR(6) NOT NULL CHECK(origin IN ('author','ai')),
 status VARCHAR(10) NOT NULL CHECK(status IN ('pending','processing','ready','failed')),
 title VARCHAR(200),
 body TEXT CHECK(body IS NULL OR char_length(body)<=200000),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 lease_id UUID,
 lease_until TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(chapter_id,source_revision,target_language),
 FOREIGN KEY(chapter_id,source_revision) REFERENCES chapter_revisions(chapter_id,revision) ON DELETE CASCADE,
 CHECK((status='ready' AND title IS NOT NULL AND body IS NOT NULL) OR (status<>'ready' AND title IS NULL AND body IS NULL)),
 CHECK((status='processing' AND lease_id IS NOT NULL AND lease_until IS NOT NULL) OR
       (status<>'processing' AND lease_id IS NULL AND lease_until IS NULL)),
 CHECK(origin='ai' OR status='ready')
);
CREATE INDEX translation_worker_idx ON chapter_translations(created_at,id) WHERE origin='ai' AND status IN ('pending','processing');
