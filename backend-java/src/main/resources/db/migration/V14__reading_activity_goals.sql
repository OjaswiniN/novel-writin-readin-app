-- Reading goals are private account preferences, not public profile fields.
ALTER TABLE reader_discovery_preferences ADD COLUMN weekly_goal_days INTEGER NOT NULL DEFAULT 0
  CHECK (weekly_goal_days BETWEEN 0 AND 7);
