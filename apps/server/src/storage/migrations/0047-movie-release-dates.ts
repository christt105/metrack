import type { Migration } from '../Migration.js';

/**
 * What release checks confirmed about each movie's premiere dates (catalog level, with the unconfirmed sightings the
 * two-looks rule needs), and the date alerts each user was sent, keyed by date so a date that moves alerts again.
 */
export const movieReleaseDatesMigration: Migration = {
  version: 47,
  name: 'movie-release-dates',
  up: (db) => {
    db.exec(`
      ALTER TABLE movie ADD COLUMN official_date TEXT;
      ALTER TABLE movie ADD COLUMN spain_date TEXT;
      ALTER TABLE movie ADD COLUMN pending_official_date TEXT;
      ALTER TABLE movie ADD COLUMN pending_spain_date TEXT;
      ALTER TABLE movie ADD COLUMN pending_official_since TEXT;
      ALTER TABLE movie ADD COLUMN pending_spain_since TEXT;
      ALTER TABLE movie ADD COLUMN dates_checked_at TEXT;
      ALTER TABLE movie ADD COLUMN official_event TEXT;
      ALTER TABLE movie ADD COLUMN official_event_at TEXT;
      ALTER TABLE movie ADD COLUMN spain_event_at TEXT;
      CREATE TABLE release_date_alert (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        subject_type TEXT NOT NULL CHECK (subject_type IN ('movie', 'season')),
        subject_id INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('date_announced', 'date_changed', 'date_es')),
        release_date TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        sent_at TEXT NOT NULL,
        UNIQUE (user_id, subject_type, subject_id, kind, release_date)
      );
    `);
  },
};
