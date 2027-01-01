import type { SqlStatement } from './SqlStatement.js';

const FREE_PARENT_ENTRY = `EXISTS (
  SELECT 1 FROM videogame_entry parent
  WHERE parent.user_id = e.user_id AND parent.videogame_id = ? AND parent.parent_id IS NULL
)`;

const HAS_NO_DLCS = `NOT EXISTS (
  SELECT 1 FROM videogame_entry dlc WHERE dlc.user_id = e.user_id AND dlc.parent_id = e.videogame_id
)`;

/**
 * Records `parentId` as the base game everyone shares for the DLC `id` when IGDB names none, then links to it the
 * entries of the other users that are not linked yet, own the base game and have no DLC of their own. A link another
 * user chose is never changed.
 */
export function shareParentStatements(
  id: number,
  parentId: number,
  userId: number,
): SqlStatement[] {
  return [
    {
      sql: `UPDATE videogame SET shared_parent_id = ?
        WHERE id = ? AND parent_igdb_id IS NULL AND shared_parent_id IS NOT ?`,
      params: [parentId, id, parentId],
    },
    {
      sql: `UPDATE videogame_entry AS e SET parent_id = ?
        WHERE e.videogame_id = ? AND e.user_id <> ? AND e.parent_id IS NULL
          AND EXISTS (SELECT 1 FROM videogame v WHERE v.id = e.videogame_id AND v.shared_parent_id = ?)
          AND ${FREE_PARENT_ENTRY} AND ${HAS_NO_DLCS}`,
      params: [parentId, id, userId, parentId, parentId],
    },
  ];
}

/** Links the user's entry of the game `id` to the base game the catalog shares for it, when the user has that game. */
export function inheritParentStatement(id: number, userId: number): SqlStatement {
  return {
    sql: `UPDATE videogame_entry AS e
      SET parent_id = (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id)
      WHERE e.user_id = ? AND e.videogame_id = ? AND e.parent_id IS NULL
        AND (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id) IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM videogame_entry parent
          WHERE parent.user_id = e.user_id AND parent.parent_id IS NULL
            AND parent.videogame_id = (SELECT v.shared_parent_id FROM videogame v WHERE v.id = e.videogame_id)
        )
        AND ${HAS_NO_DLCS}`,
    params: [userId, id],
  };
}

/** Links to the base game the user's unlinked entries that IGDB names as its DLC, or that everyone shares as one, in one statement. */
export function linkDlcsStatement(
  baseId: number,
  parentIgdbId: number,
  userId: number,
): SqlStatement {
  return {
    sql: `UPDATE videogame_entry SET parent_id = ?
      WHERE user_id = ? AND parent_id IS NULL AND videogame_id <> ?
        AND videogame_id IN (SELECT id FROM videogame WHERE shared_parent_id = ? OR parent_igdb_id = ?)`,
    params: [baseId, userId, baseId, baseId, parentIgdbId],
  };
}
