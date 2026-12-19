CREATE TABLE accounts (
 id uuid PRIMARY KEY,
 email varchar(254) NOT NULL UNIQUE,
 username varchar(40) NOT NULL UNIQUE,
 password_hash varchar(255) NOT NULL,
 display_name varchar(100) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT email_normalized CHECK (email = lower(email)),
 CONSTRAINT username_normalized CHECK (username = lower(username))
);
CREATE TABLE account_privacy (
 account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 message_policy varchar(24) NOT NULL DEFAULT 'MUTUAL_FOLLOWERS',
 show_public_groups boolean NOT NULL DEFAULT false,
 CONSTRAINT message_policy_valid CHECK (message_policy IN ('EVERYONE','FOLLOWING','MUTUAL_FOLLOWERS','NOBODY'))
);
