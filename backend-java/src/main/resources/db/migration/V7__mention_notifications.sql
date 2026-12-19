-- Explicit mode-qualified mentions avoid collisions between reader/writer handles.
CREATE FUNCTION notify_mentions() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target RECORD;
BEGIN
 IF TG_TABLE_NAME='group_messages' THEN
   FOR target IN
     SELECT DISTINCT m.account_id,m.profile_role
     FROM regexp_matches(NEW.body,'@(reader|writer):([A-Za-z0-9_]{3,32})(?![A-Za-z0-9_])','g') AS hit(parts)
     JOIN role_profiles p ON p.role=hit.parts[1] AND p.handle=lower(hit.parts[2])
     JOIN group_members m ON m.account_id=p.account_id AND m.profile_role=p.role
     WHERE m.group_id=NEW.group_id AND m.account_id<>NEW.sender_account AND NOT m.muted
     LIMIT 10
   LOOP
     PERFORM notify_profile(target.account_id,target.profile_role,'mention',NEW.id,NEW.group_id);
   END LOOP;
 ELSE
   FOR target IN
     SELECT DISTINCT p.account_id,p.role AS profile_role
     FROM regexp_matches(NEW.body,'@(reader|writer):([A-Za-z0-9_]{3,32})(?![A-Za-z0-9_])','g') AS hit(parts)
     JOIN role_profiles p ON p.role=hit.parts[1] AND p.handle=lower(hit.parts[2])
     WHERE p.account_id<>NEW.author_account
     LIMIT 10
   LOOP
     PERFORM notify_profile(target.account_id,target.profile_role,'mention',NEW.id,NEW.chapter_id);
   END LOOP;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_group_mentions AFTER INSERT ON group_messages FOR EACH ROW EXECUTE FUNCTION notify_mentions();
CREATE TRIGGER notify_comment_mentions AFTER INSERT ON chapter_comments FOR EACH ROW EXECUTE FUNCTION notify_mentions();
