import type { Migration } from '../Migration.js';

/**
 * The minutes a user spent on a game or book on one day, one row per item and day. `item_id` is the id of the
 * `videogame` or `book` row `kind` names, so the rows of an item are removed with its entry and those of a user
 * with the user.
 */
export const timeEntryMigration: Migration = {
  version: 51,
  name: 'time-entry',
  up: (db) => {
    db.exec(`
      CREATE TABLE time_entry (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('videogame', 'book')),
        item_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        minutes INTEGER NOT NULL CHECK (minutes > 0),
        UNIQUE (user_id, kind, item_id, date)
      );
    `);
  },
};
