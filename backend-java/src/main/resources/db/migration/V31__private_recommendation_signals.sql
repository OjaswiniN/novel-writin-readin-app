-- Reading-based recommendations require explicit opt-in.
ALTER TABLE reader_discovery_preferences ADD COLUMN use_reading_history BOOLEAN NOT NULL DEFAULT false;
