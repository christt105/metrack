import type { Migration } from '../Migration.js';

/**
 * The base game of a DLC shared by every user who has it: a link made by hand is recorded in the catalog when IGDB
 * names no base game, and links the other users' unlinked entries. Existing hand links are carried over when every
 * user who made one chose the same base game.
 */
export const sharedGameParentMigration: Migration = {
  version: 52,
  name: 'shared-game-parent',
  up: (db) => {
    db.exec(`
      ALTER TABLE videogame ADD COLUMN shared_parent_id INTEGER REFERENCES videogame (id) ON DELETE SET NULL;

      CREATE INDEX videogame_shared_parent ON videogame (shared_parent_id) WHERE shared_parent_id IS NOT NULL;

      UPDATE videogame SET shared_parent_id = (
        SELECT MIN(e.parent_id) FROM videogame_entry e WHERE e.videogame_id = videogame.id AND e.parent_id IS NOT NULL
      )
      WHERE parent_igdb_id IS NULL AND (
        SELECT COUNT(DISTINCT e.parent_id) FROM videogame_entry e WHERE e.videogame_id = videogame.id AND e.parent_id IS NOT NULL
      ) = 1;

      UPDATE videogame_entry AS e
      SET parent_id = (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id)
      WHERE e.parent_id IS NULL
        AND (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id) IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM videogame_entry parent
          WHERE parent.user_id = e.user_id AND parent.parent_id IS NULL
            AND parent.videogame_id = (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id)
        )
        AND NOT EXISTS (
          SELECT 1 FROM videogame_entry dlc WHERE dlc.user_id = e.user_id AND dlc.parent_id = e.videogame_id
        );
    `);
  },
};
