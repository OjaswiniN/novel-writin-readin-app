ALTER TABLE books ADD COLUMN search_document tsvector GENERATED ALWAYS AS
 (setweight(to_tsvector('simple',title),'A') || setweight(to_tsvector('simple',description),'B')) STORED;
CREATE INDEX books_search_idx ON books USING gin(search_document) WHERE status='published';
CREATE INDEX profiles_handle_prefix_idx ON role_profiles(role,handle varchar_pattern_ops);
CREATE INDEX profiles_name_search_idx ON role_profiles USING gin(to_tsvector('simple',display_name));

CREATE TABLE book_tags (
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 tag VARCHAR(40) NOT NULL,
 PRIMARY KEY(book_id,tag)
);
CREATE INDEX book_tags_lookup_idx ON book_tags(tag,book_id);
CREATE TABLE reader_discovery_preferences (
 account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 languages VARCHAR(35)[] NOT NULL DEFAULT '{}',
 tags VARCHAR(40)[] NOT NULL DEFAULT '{}',
 use_following BOOLEAN NOT NULL DEFAULT true,
 hide_started BOOLEAN NOT NULL DEFAULT false,
 language_only BOOLEAN NOT NULL DEFAULT false,
 timezone VARCHAR(80) NOT NULL DEFAULT 'UTC'
);
CREATE TABLE reading_days (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 day DATE NOT NULL,
 PRIMARY KEY(account_id,day)
);
CREATE TABLE book_reader_days (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 day DATE NOT NULL,
 PRIMARY KEY(account_id,book_id,day)
);
CREATE INDEX book_reader_days_analytics_idx ON book_reader_days(book_id,day,account_id);

CREATE FUNCTION record_reading_day() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE zone VARCHAR;
BEGIN
 IF NEW.position>0 THEN
   SELECT coalesce((select timezone from reader_discovery_preferences where account_id=NEW.account_id),'UTC') INTO zone;
   INSERT INTO reading_days(account_id,day) VALUES (NEW.account_id,(now() AT TIME ZONE zone)::date) ON CONFLICT DO NOTHING;
   IF NOT EXISTS(select 1 from books where id=NEW.book_id and author_id=NEW.account_id) THEN
     INSERT INTO book_reader_days(account_id,book_id,day) VALUES (NEW.account_id,NEW.book_id,(now() AT TIME ZONE 'UTC')::date)
       ON CONFLICT DO NOTHING;
   END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER record_reading_day_after_write AFTER INSERT OR UPDATE ON reading_progress FOR EACH ROW EXECUTE FUNCTION record_reading_day();
CREATE FUNCTION clear_reader_days_for_book() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM book_reader_days WHERE account_id=OLD.account_id AND book_id=OLD.book_id;
 RETURN OLD;
END; $$;
CREATE TRIGGER clear_reader_days_after_history_delete AFTER DELETE ON reading_progress FOR EACH ROW EXECUTE FUNCTION clear_reader_days_for_book();
