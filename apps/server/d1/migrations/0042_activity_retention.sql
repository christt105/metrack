ALTER TABLE activity ADD COLUMN suppressed INTEGER NOT NULL DEFAULT 0 CHECK (suppressed IN (0, 1));

CREATE INDEX activity_day ON activity (day);
