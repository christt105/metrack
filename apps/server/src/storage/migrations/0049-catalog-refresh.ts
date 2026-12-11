import type { Migration } from '../Migration.js';

/** When the background refresh checks the episode catalogs of each series next; null before its first check. */
export const catalogRefreshMigration: Migration = {
  version: 49,
  name: 'catalog-refresh',
  up: (db) => {
    db.exec(`
      ALTER TABLE series ADD COLUMN catalog_refresh_at TEXT;
    `);
  },
};
