import type { Migration } from '../Migration.js';

/**
 * The server timestamp at which the user pinned a series to the top of the next-episode list, null when it is not
 * pinned, and the days without activity after which a series ready to watch is set apart as stale there (0 never).
 */
export const nextPinnedMigration: Migration = {
  version: 53,
  name: 'next-pinned',
  up: (db) => {
    db.exec(`
      ALTER TABLE series_entry ADD COLUMN next_pinned_at TEXT;
      ALTER TABLE user_setting ADD COLUMN next_stale_after_days INTEGER NOT NULL DEFAULT 90 CHECK (next_stale_after_days IN (0, 30, 60, 90, 180));
    `);
  },
};
