import type { Migration } from '../Migration.js';

/**
 * When the background backfill last failed to get a season's catalog from TMDB, so a season TMDB cannot answer is
 * not asked again on every tick. The row is deleted when the catalog is stored.
 */
export const seasonCatalogAttemptMigration: Migration = {
  version: 45,
  name: 'season-catalog-attempt',
  up: (db) => {
    db.exec(`
      CREATE TABLE season_catalog_attempt (
        season_id INTEGER PRIMARY KEY REFERENCES season (id) ON DELETE CASCADE,
        attempted_at TEXT NOT NULL
      );
    `);
  },
};
