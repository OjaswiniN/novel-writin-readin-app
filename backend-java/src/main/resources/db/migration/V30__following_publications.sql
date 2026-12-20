-- Only public releases enter the feed; never reading history, votes or comments.
ALTER TABLE notification_preferences DROP CONSTRAINT notification_preferences_category_check;
ALTER TABLE notification_preferences ADD CONSTRAINT notification_preferences_category_check
 CHECK(category IN ('follow','comment','reply','award','vote','mention','group_invite','group_message','dm_request','direct_message','book_update'));

CREATE TABLE publication_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
 chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX publication_book_once ON publication_events(book_id) WHERE chapter_id IS NULL;
CREATE UNIQUE INDEX publication_chapter_once ON publication_events(chapter_id) WHERE chapter_id IS NOT NULL;
CREATE INDEX publication_book_feed_idx ON publication_events(book_id,created_at DESC,id DESC);
-- Historical books have a known publication date; old chapter release dates are unknown.
INSERT INTO publication_events(book_id,created_at)
 SELECT id,published_at FROM books WHERE status='published' AND published_at IS NOT NULL;

CREATE VIEW following_publications AS
 SELECT f.follower_account AS account_id,f.follower_role AS profile_role,
 e.id,e.book_id,e.chapter_id,e.created_at,b.title AS book_title,r.title AS chapter_title,
 p.handle AS author_handle,p.display_name AS author_name
 FROM profile_follows f
 JOIN books b ON b.author_id=f.target_account
 JOIN accounts a ON a.id=b.author_id AND a.status='active'
 JOIN role_profiles p ON p.account_id=b.author_id AND p.role='writer'
 JOIN publication_events e ON e.book_id=b.id
 LEFT JOIN chapters c ON c.id=e.chapter_id AND c.book_id=b.id
 LEFT JOIN chapter_revisions r ON r.chapter_id=c.id AND r.revision=c.published_revision
 WHERE f.target_role='writer' AND b.status='published' AND b.moderation_state<>'blocked'
 AND (e.chapter_id IS NULL OR r.chapter_id IS NOT NULL)
 AND NOT EXISTS (SELECT 1 FROM account_blocks ab
   WHERE (ab.blocker=f.follower_account AND ab.blocked=b.author_id)
      OR (ab.blocker=b.author_id AND ab.blocked=f.follower_account));

CREATE VIEW visible_notifications AS
 SELECT n.*,p.book_title,p.chapter_title,p.author_name
 FROM notifications n
 LEFT JOIN following_publications p ON n.category='book_update'
 AND p.account_id=n.account_id AND p.profile_role=n.profile_role AND p.id=n.resource_id
 WHERE n.category<>'book_update' OR p.id IS NOT NULL;

CREATE FUNCTION notify_publication_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO notifications(account_id,profile_role,category,resource_id,context_id)
 SELECT p.account_id,p.profile_role,'book_update',NEW.id,NEW.book_id
 FROM following_publications p
 LEFT JOIN notification_preferences pref ON pref.account_id=p.account_id
   AND pref.profile_role=p.profile_role AND pref.category='book_update'
 WHERE p.id=NEW.id AND coalesce(pref.in_app,true);
 RETURN NEW;
END; $$;
CREATE TRIGGER publication_event_notify AFTER INSERT ON publication_events
 FOR EACH ROW EXECUTE FUNCTION notify_publication_event();

CREATE FUNCTION record_book_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='published' AND OLD.status<>'published' THEN
   INSERT INTO publication_events(book_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER book_publication_event AFTER UPDATE OF status ON books
 FOR EACH ROW EXECUTE FUNCTION record_book_publication();

CREATE FUNCTION record_chapter_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.published_revision IS NULL AND NEW.published_revision IS NOT NULL
 AND EXISTS(SELECT 1 FROM books WHERE id=NEW.book_id AND status='published' AND moderation_state<>'blocked') THEN
   INSERT INTO publication_events(book_id,chapter_id) VALUES(NEW.book_id,NEW.id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER chapter_publication_event AFTER UPDATE OF published_revision ON chapters
 FOR EACH ROW EXECUTE FUNCTION record_chapter_publication();
