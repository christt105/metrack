import type { Migration } from '../Migration.js';

export const animeDetectionMigration: Migration = {
  version: 61,
  name: 'anime-detection',
  up: (db) => {
    db.exec(`
      ALTER TABLE movie ADD COLUMN original_language TEXT;
      ALTER TABLE series ADD COLUMN original_language TEXT;
      ALTER TABLE movie_entry ADD COLUMN anime_override INTEGER CHECK (anime_override IN (0, 1));
      ALTER TABLE series_entry ADD COLUMN anime_override INTEGER CHECK (anime_override IN (0, 1));
      CREATE INDEX idx_movie_missing_details ON movie (id)
        WHERE tmdb_id IS NOT NULL AND (runtime IS NULL OR original_language IS NULL);
      CREATE INDEX idx_series_missing_details ON series (id)
        WHERE tmdb_id IS NOT NULL AND original_language IS NULL;
    `);
  },
};
