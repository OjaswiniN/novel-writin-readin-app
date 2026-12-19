ALTER TABLE accounts ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','deactivated'));
CREATE TABLE auth_attempts (
 key_hash CHAR(64) NOT NULL,
 window_number BIGINT NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts>0),
 PRIMARY KEY(key_hash,window_number)
);
CREATE INDEX auth_attempts_window_idx ON auth_attempts(window_number);

CREATE TABLE profile_permissions (
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 dm_policy VARCHAR(10) NOT NULL DEFAULT 'everyone' CHECK(dm_policy IN ('everyone','following','nobody')),
 invite_policy VARCHAR(10) NOT NULL DEFAULT 'everyone' CHECK(invite_policy IN ('everyone','following','nobody')),
 PRIMARY KEY(account_id,profile_role),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE TABLE account_blocks (
 blocker UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 blocked UUID NOT NULL,
 blocked_role VARCHAR(6) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(blocker,blocked),
 CHECK(blocker<>blocked),
 FOREIGN KEY(blocked,blocked_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX account_blocks_reverse_idx ON account_blocks(blocked,blocker);

CREATE TABLE safety_reports (
 id UUID PRIMARY KEY,
 reporter UUID NOT NULL,
 reporter_role VARCHAR(6) NOT NULL,
 target_type VARCHAR(16) NOT NULL CHECK(target_type IN ('profile','book','comment','group','group_message','direct_message')),
 target_id UUID NOT NULL,
 target_role VARCHAR(6),
 reason VARCHAR(32) NOT NULL CHECK(reason IN ('harassment','spam','hate','sexual_content','copyright','other')),
 details VARCHAR(2000) NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','reviewing','resolved','dismissed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reporter,reporter_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX safety_reports_reporter_idx ON safety_reports(reporter,reporter_role,created_at DESC,id DESC);
CREATE INDEX safety_reports_queue_idx ON safety_reports(status,created_at,id);
CREATE TABLE user_feedback (
 id UUID PRIMARY KEY,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 message VARCHAR(4000) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
