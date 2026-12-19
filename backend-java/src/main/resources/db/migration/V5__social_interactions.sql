CREATE TABLE profile_follows (
 follower_account UUID NOT NULL,
 follower_role VARCHAR(6) NOT NULL,
 target_account UUID NOT NULL,
 target_role VARCHAR(6) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(follower_account,follower_role,target_account,target_role),
 CHECK(follower_account<>target_account),
 FOREIGN KEY(follower_account,follower_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE,
 FOREIGN KEY(target_account,target_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX profile_follow_target_idx ON profile_follows(target_account,target_role,follower_account,follower_role);

CREATE TABLE chapter_comments (
 id UUID PRIMARY KEY,
 book_id UUID NOT NULL,
 chapter_id UUID NOT NULL,
 chapter_revision INTEGER NOT NULL,
 author_account UUID NOT NULL,
 author_role VARCHAR(6) NOT NULL,
 parent_id UUID,
 body VARCHAR(4000) NOT NULL,
 anonymous BOOLEAN NOT NULL DEFAULT false,
 start_offset INTEGER,
 end_offset INTEGER,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ,
 UNIQUE(id,chapter_id,chapter_revision),
 FOREIGN KEY(book_id,chapter_id) REFERENCES chapters(book_id,id) ON DELETE CASCADE,
 FOREIGN KEY(chapter_id,chapter_revision) REFERENCES chapter_revisions(chapter_id,revision),
 FOREIGN KEY(author_account,author_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE,
 FOREIGN KEY(parent_id,chapter_id,chapter_revision) REFERENCES chapter_comments(id,chapter_id,chapter_revision) ON DELETE CASCADE,
 CHECK((start_offset IS NULL AND end_offset IS NULL) OR
       (start_offset IS NOT NULL AND end_offset IS NOT NULL AND start_offset>=0 AND end_offset>start_offset AND parent_id IS NULL))
);
CREATE INDEX chapter_comments_feed_idx ON chapter_comments(chapter_id,chapter_revision,parent_id,created_at,id);
CREATE INDEX chapter_comments_author_idx ON chapter_comments(author_account,author_role);
CREATE TABLE comment_likes (
 comment_id UUID NOT NULL REFERENCES chapter_comments(id) ON DELETE CASCADE,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 PRIMARY KEY(comment_id,account_id)
);
CREATE TABLE comment_awards (
 comment_id UUID NOT NULL REFERENCES chapter_comments(id) ON DELETE CASCADE,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 award VARCHAR(12) NOT NULL CHECK(award IN ('heart','spark','ink','applause','gem')),
 PRIMARY KEY(comment_id,account_id,award)
);
CREATE TABLE chapter_votes (
 chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 anonymous BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(chapter_id,account_id),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
