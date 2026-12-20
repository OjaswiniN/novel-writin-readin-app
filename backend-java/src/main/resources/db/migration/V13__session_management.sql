-- Session identifiers are independent of bearer tokens and safe to list to the owning account.
ALTER TABLE sessions ADD COLUMN session_id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sessions ADD CONSTRAINT sessions_session_id_key UNIQUE(session_id);
-- Existing sessions have no reliable issue date. Do not invent one.
ALTER TABLE sessions ADD COLUMN created_at TIMESTAMPTZ;
ALTER TABLE sessions ALTER COLUMN created_at SET DEFAULT now();
CREATE INDEX sessions_account_session_id_idx ON sessions(account_id,session_id);
