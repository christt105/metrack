ALTER TABLE series_entry ADD COLUMN next_pinned_at TEXT;
ALTER TABLE user_setting ADD COLUMN next_stale_after_days INTEGER NOT NULL DEFAULT 90 CHECK (next_stale_after_days IN (0, 30, 60, 90, 180));
