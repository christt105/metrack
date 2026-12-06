import type { Migration } from '../Migration.js';

/**
 * The dates Steam gives: when a game was last played, the UTC day of each unlocked achievement, one playtime
 * total per game and month, and when each user's library was last refreshed from Steam. A null
 * `achievement_unlocks` means unknown, an empty array means checked with nothing unlocked.
 */
export const steamDatesMigration: Migration = {
  version: 44,
  name: 'steam-dates',
  up: (db) => {
    db.exec(`
      ALTER TABLE videogame_entry ADD COLUMN last_played_at TEXT;
      ALTER TABLE videogame_entry ADD COLUMN achievement_unlocks TEXT;

      CREATE TABLE videogame_playtime_snapshot (
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        videogame_id INTEGER NOT NULL REFERENCES videogame (id) ON DELETE CASCADE,
        month TEXT NOT NULL,
        minutes INTEGER NOT NULL CHECK (minutes >= 0),
        recorded_at TEXT NOT NULL,
        PRIMARY KEY (user_id, videogame_id, month)
      );

      CREATE INDEX videogame_playtime_snapshot_game ON videogame_playtime_snapshot (videogame_id);

      CREATE TABLE steam_refresh (
        user_id INTEGER PRIMARY KEY REFERENCES user (id) ON DELETE CASCADE,
        refreshed_at TEXT NOT NULL
      );
    `);
  },
};
