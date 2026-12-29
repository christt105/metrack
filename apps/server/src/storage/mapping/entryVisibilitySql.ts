import type { ActivityCollection } from '@metrack/domain';
import { VISIBLE_PERSON_SQL } from './communitySql.js';
import { USER_ORDERING_SQL, userOrderingSql } from './seasonOrderingSql.js';

/** Condition over a season `c` and someone's entry `e` of it: their public page shows the season. */
export const PUBLISHED_SEASON_SQL = `e.pending_review = 0 AND ${USER_ORDERING_SQL}`;

const entryOf =
  (collection: string) =>
  (item: string): string => `SELECT 1 FROM ${collection}_entry e
    WHERE e.user_id = u.id AND e.${collection}_id = ${item} AND e.pending_review = 0`;

const SERIES_SEASON_ENTRY_SQL = `SELECT 1 FROM season c CROSS JOIN season_entry e ON e.season_id = c.id AND e.user_id = u.id
      WHERE c.series_id = se.series_id AND c.episode_group = ${userOrderingSql('u.id', 'se.series_id')}`;

/** Conditions over a user `u` and the SQL of an item id: whether that user's public page shows the item. */
const PUBLISHED: Readonly<Record<ActivityCollection, (item: string) => string>> = {
  movie: entryOf('movie'),
  videogame: entryOf('videogame'),
  book: entryOf('book'),
  season: (
    item,
  ) => `SELECT 1 FROM season c JOIN season_entry e ON e.season_id = c.id AND e.user_id = u.id
    WHERE c.id = ${item} AND ${PUBLISHED_SEASON_SQL}`,
  series: (
    item,
  ) => `SELECT 1 FROM series_entry se WHERE se.user_id = u.id AND se.series_id = ${item}
      AND (EXISTS (${SERIES_SEASON_ENTRY_SQL} AND e.pending_review = 0) OR NOT EXISTS (${SERIES_SEASON_ENTRY_SQL}))`,
};

const OWNER: Readonly<Record<'handle' | 'id' | 'follower', string>> = {
  handle: 'u.handle = ? COLLATE NOCASE',
  id: 'u.id = ?',
  follower: 'u.id IN (SELECT followee_id FROM follow WHERE follower_id = ?)',
};

/**
 * Selects columns of the owner of an entry while others may see it: their public page is on, no account deletion
 * is pending and the page shows the item. By `follower` it selects every such owner the follower follows. Binds the
 * handle or id of the owner, or the id of the follower, and the item id, after the parameters of the columns.
 */
export function visibleOwnerSql(
  collection: ActivityCollection,
  by: keyof typeof OWNER,
  columns = 'u.id',
): string {
  return `SELECT ${columns} FROM user u JOIN user_setting settings ON settings.user_id = u.id
  WHERE ${OWNER[by]} AND ${VISIBLE_PERSON_SQL}
    AND EXISTS (${PUBLISHED[collection]('?')})`;
}

/** Condition over a user `u` and a row that names an entry: their public page shows the entry. */
export function publishedEntrySql(row: string): string {
  const cases = Object.entries(PUBLISHED).map(
    ([collection, shows]) => `WHEN '${collection}' THEN EXISTS (${shows(`${row}.item_id`)})`,
  );
  return `CASE ${row}.collection ${cases.join(' ')} END`;
}
