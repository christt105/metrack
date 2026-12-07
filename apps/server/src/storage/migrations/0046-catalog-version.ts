import type { Migration } from '../Migration.js';

/**
 * A single counter that grows whenever a write changes what a shared catalog row shows, so the library list of
 * every user who holds that row revalidates. It has at most one row (`id` 1), created by the first bump.
 */
export const catalogVersionMigration: Migration = {
  version: 46,
  name: 'catalog-version',
  up: (db) => {
    db.exec(`
      CREATE TABLE catalog_version (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL
      );
    `);
  },
};
