import type { Migration } from '../Migration.js';

export const episodeWatchStateMigration: Migration = {
  version: 55,
  name: 'episode-watch-state',
  up: (db) => {
    db.exec(`
      ALTER TABLE series_episode_entry ADD COLUMN write_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE series_episode_entry ADD COLUMN episode_positions TEXT NOT NULL DEFAULT '{}';
    `);
  },
};
