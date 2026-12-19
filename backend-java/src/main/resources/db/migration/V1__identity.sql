CREATE TABLE accounts (
 id UUID PRIMARY KEY,
 login_name VARCHAR(32) NOT NULL UNIQUE,
 password_hash TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE role_profiles (
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 role VARCHAR(6) NOT NULL CHECK (role IN ('reader','writer')),
 handle VARCHAR(32) NOT NULL CHECK (handle = lower(handle)),
 display_name VARCHAR(80) NOT NULL,
 bio VARCHAR(1000) NOT NULL DEFAULT '',
 PRIMARY KEY (account_id,role),
 UNIQUE(role,handle)
);
CREATE TABLE sessions (
 token_hash CHAR(64) PRIMARY KEY,
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
CREATE INDEX sessions_account_idx ON sessions(account_id);
