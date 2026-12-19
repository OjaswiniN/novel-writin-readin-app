ALTER TABLE accounts DROP CONSTRAINT accounts_status_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_status_check CHECK(status IN ('active','deactivated','suspended'));

CREATE TABLE admin_staff (
 account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 staff_role VARCHAR(9) NOT NULL CHECK(staff_role IN ('admin','moderator')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE books ADD COLUMN moderation_state VARCHAR(7) NOT NULL DEFAULT 'clear' CHECK(moderation_state IN ('clear','blocked'));
ALTER TABLE books ADD CONSTRAINT blocked_book_not_published CHECK(moderation_state='clear' OR status='draft');

ALTER TABLE user_feedback ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','reviewing','resolved'));
CREATE INDEX feedback_status_idx ON user_feedback(status,created_at,id);
CREATE TABLE admin_audit (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
 actor_role VARCHAR(9) NOT NULL,
 action VARCHAR(40) NOT NULL,
 target_type VARCHAR(20) NOT NULL,
 target_id UUID NOT NULL,
 reason VARCHAR(500) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_time_idx ON admin_audit(created_at DESC,id DESC);
