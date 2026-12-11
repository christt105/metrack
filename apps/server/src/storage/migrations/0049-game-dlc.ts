import type { Migration } from '../Migration.js';

/**
 * DLC and expansions as games of their own linked to their base game. The catalog keeps what IGDB says (the kind of
 * add-on and the IGDB id of its base game); each entry keeps the game of the user's library it belongs to.
 */
export const gameDlcMigration: Migration = {
  version: 49,
  name: 'game-dlc',
  up: (db) => {
    db.exec(`
      ALTER TABLE videogame ADD COLUMN game_type TEXT CHECK (game_type IS NULL OR game_type IN ('dlc', 'expansion'));
      ALTER TABLE videogame ADD COLUMN parent_igdb_id INTEGER;
      ALTER TABLE videogame_entry ADD COLUMN parent_id INTEGER REFERENCES videogame (id) ON DELETE SET NULL;

      CREATE INDEX videogame_parent_igdb ON videogame (parent_igdb_id) WHERE parent_igdb_id IS NOT NULL;
      CREATE INDEX videogame_entry_parent ON videogame_entry (parent_id) WHERE parent_id IS NOT NULL;
    `);
  },
};
