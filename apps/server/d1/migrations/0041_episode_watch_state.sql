ALTER TABLE series_episode_entry ADD COLUMN write_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE series_episode_entry ADD COLUMN episode_positions TEXT NOT NULL DEFAULT '{}';
