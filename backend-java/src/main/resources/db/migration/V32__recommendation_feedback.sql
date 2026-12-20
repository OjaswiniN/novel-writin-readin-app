CREATE TABLE reader_recommendation_feedback (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 book_id UUID REFERENCES books(id) ON DELETE CASCADE,
 author_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
 choice VARCHAR(20) NOT NULL CHECK(choice IN ('more_like_this','not_interested','hide_author')),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK((choice='hide_author' AND author_id IS NOT NULL AND book_id IS NULL)
    OR (choice IN ('more_like_this','not_interested') AND book_id IS NOT NULL AND author_id IS NULL)),
 UNIQUE(account_id,book_id),
 UNIQUE(account_id,author_id)
);
CREATE INDEX reader_feedback_recent_idx ON reader_recommendation_feedback(account_id,updated_at DESC,id DESC);
CREATE INDEX reader_feedback_positive_idx ON reader_recommendation_feedback(account_id,updated_at DESC,id DESC) WHERE choice='more_like_this';
