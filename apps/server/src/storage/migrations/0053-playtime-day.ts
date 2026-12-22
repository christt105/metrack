import type { Migration } from '../Migration.js';

/**
 * The minutes of Steam playtime a game gained on each UTC day, summed from the rises of its lifetime total between
 * refreshes. `videogame_id` is the id of the `videogame` row, so the rows of a game are removed with its entry and
 * those of a user with the user.
 */
export const playtimeDayMigration: Migration = {
  version: 53,
  name: 'playtime-day',
  up: (db) => {
    db.exec(`
      CREATE TABLE videogame_playtime_day (
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        videogame_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        minutes INTEGER NOT NULL CHECK (minutes > 0),
        PRIMARY KEY (user_id, videogame_id, day)
      );
    `);
  },
};
