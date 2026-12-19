CREATE TABLE community_groups (
 id UUID PRIMARY KEY,
 name VARCHAR(100) NOT NULL,
 description VARCHAR(1000) NOT NULL DEFAULT '',
 visibility VARCHAR(7) NOT NULL CHECK (visibility IN ('public','private')),
 approval_required BOOLEAN NOT NULL DEFAULT false,
 member_invites BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX community_public_idx ON community_groups(id) WHERE visibility='public';

CREATE TABLE group_members (
 id UUID PRIMARY KEY,
 group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 member_role VARCHAR(6) NOT NULL CHECK(member_role IN ('owner','admin','member')),
 muted BOOLEAN NOT NULL DEFAULT false,
 joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(group_id,account_id,profile_role),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE UNIQUE INDEX group_one_owner_idx ON group_members(group_id) WHERE member_role='owner';
CREATE INDEX group_members_account_idx ON group_members(account_id,profile_role,group_id);

CREATE TABLE group_invitations (
 id UUID PRIMARY KEY,
 group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 UNIQUE(group_id, account_id, profile_role),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
CREATE INDEX group_invitations_target_idx ON group_invitations(account_id,profile_role);
CREATE TABLE group_invite_links (
 group_id UUID PRIMARY KEY REFERENCES community_groups(id) ON DELETE CASCADE,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE group_join_requests (
 id UUID PRIMARY KEY,
 group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
 account_id UUID NOT NULL,
 profile_role VARCHAR(6) NOT NULL,
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(group_id,account_id,profile_role),
 FOREIGN KEY(account_id,profile_role) REFERENCES role_profiles(account_id,role) ON DELETE CASCADE
);
