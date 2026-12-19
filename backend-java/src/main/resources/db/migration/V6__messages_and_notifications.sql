CREATE TABLE notification_preferences (
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 category VARCHAR(24) NOT NULL CHECK(category IN ('follow','comment','reply','award','vote','mention','group_invite','group_message','dm_request','direct_message')),
 in_app BOOLEAN NOT NULL DEFAULT true,
 email BOOLEAN NOT NULL DEFAULT false,
 PRIMARY KEY(account_id,profile_role,category),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE TABLE notifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 category VARCHAR(24) NOT NULL,
 resource_id UUID NOT NULL,
 context_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 read_at TIMESTAMPTZ,
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX notifications_inbox_idx ON notifications(account_id,profile_role,created_at DESC,id DESC);
CREATE INDEX notifications_unread_idx ON notifications(account_id,profile_role) WHERE read_at IS NULL;

CREATE TABLE direct_threads (
 id UUID PRIMARY KEY,
 account_a UUID NOT NULL,
 role_a VARCHAR(6) NOT NULL,
 account_b UUID NOT NULL,
 role_b VARCHAR(6) NOT NULL,
 requester_a BOOLEAN NOT NULL,
 state VARCHAR(8) NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(account_a<account_b),
 UNIQUE(account_a,role_a,account_b,role_b),
 FOREIGN KEY(account_a,role_a) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE,
 FOREIGN KEY(account_b,role_b) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX direct_threads_a_idx ON direct_threads(account_a,role_a,id);
CREATE INDEX direct_threads_b_idx ON direct_threads(account_b,role_b,id);
CREATE TABLE direct_messages (
 id UUID PRIMARY KEY,
 thread_id UUID NOT NULL REFERENCES direct_threads(id) ON DELETE CASCADE,
 sender_a BOOLEAN NOT NULL,
 body VARCHAR(4000) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ
);
CREATE INDEX direct_messages_thread_idx ON direct_messages(thread_id,created_at DESC,id DESC);

CREATE TABLE group_messages (
 id UUID PRIMARY KEY,
 group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
 sender_account UUID NOT NULL,
 sender_role VARCHAR(6) NOT NULL,
 body VARCHAR(4000) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ,
 UNIQUE(group_id,id),
 FOREIGN KEY(sender_account,sender_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX group_messages_feed_idx ON group_messages(group_id,created_at DESC,id DESC);
CREATE TABLE group_pins (
 group_id UUID PRIMARY KEY REFERENCES community_groups(id) ON DELETE CASCADE,
 message_id UUID NOT NULL,
 pinned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(group_id,message_id) REFERENCES group_messages(group_id,id) ON DELETE CASCADE
);

CREATE FUNCTION notify_profile(target UUID,target_role VARCHAR,kind VARCHAR,resource UUID,context UUID)
RETURNS void LANGUAGE sql AS $$
 INSERT INTO notifications(account_id,profile_role,category,resource_id,context_id)
 SELECT target,target_role,kind,resource,context
 WHERE coalesce((SELECT in_app FROM notification_preferences
 WHERE account_id=target AND profile_role=target_role AND category=kind),true)
$$;

-- Follow notifications use an opaque resource identity, not the follower's shared account UUID.
CREATE FUNCTION notify_follow() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM notify_profile(NEW.target_account,NEW.target_role,'follow',gen_random_uuid(),NULL);
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_follow_insert AFTER INSERT ON profile_follows FOR EACH ROW EXECUTE FUNCTION notify_follow();

CREATE FUNCTION notify_comment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE author UUID; parent_author UUID; parent_role VARCHAR;
BEGIN
 SELECT author_id INTO author FROM books WHERE id=NEW.book_id;
 IF author<>NEW.author_account THEN
   PERFORM notify_profile(author,'writer','comment',NEW.id,NEW.chapter_id);
 END IF;
 IF NEW.parent_id IS NOT NULL THEN
   SELECT author_account,author_role INTO parent_author,parent_role FROM chapter_comments WHERE id=NEW.parent_id;
   IF parent_author<>NEW.author_account AND NOT(parent_author=author AND parent_role='writer') THEN
     PERFORM notify_profile(parent_author,parent_role,'reply',NEW.id,NEW.chapter_id);
   END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_comment_insert AFTER INSERT ON chapter_comments FOR EACH ROW EXECUTE FUNCTION notify_comment();

CREATE FUNCTION notify_award() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE recipient UUID; recipient_role VARCHAR;
BEGIN
 SELECT author_account,author_role INTO recipient,recipient_role FROM chapter_comments WHERE id=NEW.comment_id;
 IF recipient<>NEW.account_id THEN
   PERFORM notify_profile(recipient,recipient_role,'award',NEW.comment_id,NULL);
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_award_insert AFTER INSERT ON comment_awards FOR EACH ROW EXECUTE FUNCTION notify_award();

CREATE FUNCTION notify_vote() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE recipient UUID;
BEGIN
 SELECT b.author_id INTO recipient FROM chapters c JOIN books b ON b.id=c.book_id WHERE c.id=NEW.chapter_id;
 IF recipient<>NEW.account_id THEN PERFORM notify_profile(recipient,'writer','vote',NEW.chapter_id,NULL); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_vote_insert AFTER INSERT ON chapter_votes FOR EACH ROW EXECUTE FUNCTION notify_vote();

CREATE FUNCTION notify_group_invite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM notify_profile(NEW.account_id,NEW.profile_role,'group_invite',NEW.id,NEW.group_id);
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_group_invite_insert AFTER INSERT ON group_invitations FOR EACH ROW EXECUTE FUNCTION notify_group_invite();
