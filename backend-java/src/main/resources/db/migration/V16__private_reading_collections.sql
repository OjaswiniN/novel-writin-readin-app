-- Extend the existing private annotation model without discarding existing highlights/bookmarks.
DO $$
DECLARE constraint_name text;
BEGIN
 FOR constraint_name IN SELECT conname FROM pg_constraint
   WHERE conrelid='reading_annotations'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%kind%'
 LOOP
   EXECUTE format('ALTER TABLE reading_annotations DROP CONSTRAINT %I',constraint_name);
 END LOOP;
END $$;
ALTER TABLE reading_annotations ALTER COLUMN kind TYPE varchar(10);
ALTER TABLE reading_annotations ADD CONSTRAINT annotation_kind_check CHECK(kind IN ('bookmark','highlight','note','quote','vocabulary'));
ALTER TABLE reading_annotations ADD CONSTRAINT annotation_range_check CHECK(
 (kind='bookmark' AND start_offset=end_offset) OR (kind<>'bookmark' AND end_offset>start_offset));
ALTER TABLE reading_annotations ADD COLUMN color varchar(7) CHECK(color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE reading_annotations ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0);
CREATE INDEX reading_annotations_recent_idx ON reading_annotations(account_id,kind,created_at DESC,id DESC);
CREATE INDEX reading_annotations_chapter_idx ON reading_annotations(account_id,book_id,chapter_id,chapter_revision,id);
