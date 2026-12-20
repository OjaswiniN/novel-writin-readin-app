-- Internal daily audience events. No individual-reader analytics endpoint.
-- Deliberately no historical backfill from latest reading progress.
CREATE TABLE chapter_reader_days (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID NOT NULL,
 chapter_id UUID NOT NULL,
 day DATE NOT NULL,
 PRIMARY KEY(account_id,book_id,chapter_id,day),
 FOREIGN KEY(book_id,chapter_id) REFERENCES chapters(book_id,id) ON DELETE CASCADE
);
CREATE INDEX chapter_reader_days_book_range_idx ON chapter_reader_days(book_id,day,chapter_id,account_id);
CREATE OR REPLACE FUNCTION record_reading_day() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE zone VARCHAR;
BEGIN
 IF NEW.position>0 THEN
   SELECT coalesce((select timezone from reader_discovery_preferences where account_id=NEW.account_id),'UTC') INTO zone;
   INSERT INTO reading_days(account_id,day) VALUES (NEW.account_id,(now() AT TIME ZONE zone)::date) ON CONFLICT DO NOTHING;
   IF NOT EXISTS(select 1 from books where id=NEW.book_id and author_id=NEW.account_id) THEN
     INSERT INTO book_reader_days(account_id,book_id,day) VALUES (NEW.account_id,NEW.book_id,(now() AT TIME ZONE 'UTC')::date)
       ON CONFLICT DO NOTHING;
     INSERT INTO chapter_reader_days(account_id,book_id,chapter_id,day)
       VALUES (NEW.account_id,NEW.book_id,NEW.chapter_id,(now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING;
   END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION clear_reader_days_for_book() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM book_reader_days WHERE account_id=OLD.account_id AND book_id=OLD.book_id;
 DELETE FROM chapter_reader_days WHERE account_id=OLD.account_id AND book_id=OLD.book_id;
 RETURN OLD;
END; $$;
