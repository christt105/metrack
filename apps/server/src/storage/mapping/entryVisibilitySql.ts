import type { ActivityCollection } from '@metrack/domain';
import { VISIBLE_PERSON_SQL } from './communitySql.js';
import { USER_ORDERING_SQL } from './seasonOrderingSql.js';

const entryOf = (collection: string): string => `SELECT 1 FROM ${collection}_entry e
    WHERE e.user_id = u.id AND e.${collection}_id = ? AND e.pending_review = 0`;

/** Conditions over a user `u`, each binding an item id: whether that user's public page shows the item. */
const PUBLISHED: Readonly<Record<ActivityCollection, string>> = {
  movie: entryOf('movie'),
  videogame: entryOf('videogame'),
  book: entryOf('book'),
  season: `SELECT 1 FROM season c JOIN season_entry e ON e.season_id = c.id AND e.user_id = u.id
    WHERE c.id = ? AND e.pending_review = 0 AND ${USER_ORDERING_SQL}`,
  series: `SELECT 1 FROM series_entry se WHERE se.user_id = u.id AND se.series_id = ? AND COALESCE((
      SELECT MAX(1 - e.pending_review) FROM season c JOIN season_entry e ON e.season_id = c.id AND e.user_id = u.id
      WHERE c.series_id = se.series_id AND ${USER_ORDERING_SQL}
    ), 1) = 1`,
};

/**
 * Selects columns of the owner of an entry while others may see it: their public page is on, no account deletion
 * is pending and the page shows the item. Binds the handle or id of the owner and the item id, after the
 * parameters of the columns.
 */
export function visibleOwnerSql(
  collection: ActivityCollection,
  by: 'handle' | 'id',
  columns = 'u.id',
): string {
  return `SELECT ${columns} FROM user u JOIN user_setting settings ON settings.user_id = u.id
  WHERE ${by === 'handle' ? 'u.handle = ? COLLATE NOCASE' : 'u.id = ?'} AND ${VISIBLE_PERSON_SQL}
    AND EXISTS (${PUBLISHED[collection]})`;
}
