import { USER_ORDERING_SQL } from './seasonOrderingSql.js';

export const ACTIVITY_PAGE_LIMIT = 120;
export const ACTIVITY_DENSE_LIMIT = 1200;
export const ACTIVITY_PRUNE_LIMIT = 500;

export const VISIBLE_PERSON_SQL =
  'settings.public_page = 1 AND u.handle IS NOT NULL AND u.deletion_requested_at IS NULL';

export const PEOPLE_SQL = `SELECT u.id, u.name, u.handle, settings.public_avatar AS avatar,
    outgoing.followee_id IS NOT NULL AS following, incoming.follower_id IS NOT NULL AS follows_you,
    COALESCE(outgoing.notify, 0) AS notify
  FROM user u JOIN user_setting settings ON settings.user_id = u.id
  LEFT JOIN follow outgoing ON outgoing.follower_id = ? AND outgoing.followee_id = u.id
  LEFT JOIN follow incoming ON incoming.follower_id = u.id AND incoming.followee_id = ?
  WHERE ${VISIBLE_PERSON_SQL}`;

export const VISIBLE_TARGET_SQL = `SELECT u.id FROM user u JOIN user_setting settings ON settings.user_id = u.id
  WHERE u.id = ? AND u.id <> ? AND ${VISIBLE_PERSON_SQL}`;

/** Follows someone visible, or only changes the notifications when they are followed. Binds a null to keep them. */
export const FOLLOW_SQL = `INSERT INTO follow (follower_id, followee_id, created_at, notify)
  SELECT ?1, u.id, ?2, COALESCE(?4, 1) FROM user u JOIN user_setting settings ON settings.user_id = u.id
  WHERE u.id = ?3 AND u.id <> ?1 AND ${VISIBLE_PERSON_SQL}
  ON CONFLICT (follower_id, followee_id) DO UPDATE SET notify = COALESCE(?4, notify)`;

export const UNFOLLOW_SQL = `DELETE FROM follow WHERE follower_id = ? AND followee_id IN (${VISIBLE_TARGET_SQL})`;

export const FOLLOW_EXPORT_SQL =
  'SELECT followee_id, created_at, notify FROM follow WHERE follower_id = ? ORDER BY followee_id';
export const ACTIVITY_EXPORT_SQL =
  'SELECT * FROM activity WHERE user_id = ? AND suppressed = 0 ORDER BY day DESC, updated_at DESC, id DESC';
export const PRUNE_ACTIVITY_SQL = `DELETE FROM activity WHERE id IN (
  SELECT id FROM activity WHERE day < ? ORDER BY day, id LIMIT ${ACTIVITY_PRUNE_LIMIT}
)`;

const SERIES_PUBLISHED_SQL = `COALESCE((
  SELECT MAX(1 - e.pending_review) FROM season c JOIN season_entry e ON e.season_id = c.id
  WHERE e.user_id = a.user_id AND c.series_id = sc.id AND ${USER_ORDERING_SQL}
), 1) = 1`;

/** A column of a catalog row as the user of the entry sees it, with their own edits over the catalog. */
export function field(catalog: string, entry: string, column: string): string {
  return `CASE WHEN json_type(${entry}.overrides, '$.${column}') IS NULL
    THEN ${catalog}.${column} ELSE json_extract(${entry}.overrides, '$.${column}') END`;
}

function mediaJoins(kind: string, alias: string): string {
  return `LEFT JOIN ${kind}_entry ${alias}e
      ON a.collection = '${kind}' AND ${alias}e.user_id = a.user_id AND ${alias}e.${kind}_id = a.item_id
    LEFT JOIN ${kind} ${alias}c ON ${alias}c.id = ${alias}e.${kind}_id`;
}

export const ACTIVITY_COLUMNS = `a.*, u.name, u.handle, settings.public_avatar AS avatar,
    sn.series_id, sn.number AS season_number,
    COALESCE(${field('sc', 'se', 'title')}, ${field('mc', 'me', 'title')},
      ${field('gc', 'ge', 'title')}, ${field('bc', 'be', 'title')}) AS title,
    CASE a.collection
      WHEN 'movie' THEN ${field('mc', 'me', 'cover')}
      WHEN 'videogame' THEN ${field('gc', 'ge', 'cover')}
      WHEN 'book' THEN ${field('bc', 'be', 'cover')}
      ELSE ${field('sc', 'se', 'cover')}
    END AS cover`;

/** What `ACTIVITY_COLUMNS` and `VISIBLE_ACTIVITY_SQL` read about an activity row `a`. */
export const ACTIVITY_JOINS = `JOIN user u ON u.id = a.user_id
    JOIN user_setting settings ON settings.user_id = u.id
    ${mediaJoins('movie', 'm')}
    ${mediaJoins('videogame', 'g')}
    ${mediaJoins('book', 'b')}
    LEFT JOIN season_entry sne ON a.collection = 'season' AND sne.user_id = a.user_id AND sne.season_id = a.item_id
    LEFT JOIN season sn ON sn.id = sne.season_id
    LEFT JOIN series_entry se ON se.user_id = a.user_id AND se.series_id =
      CASE a.collection WHEN 'series' THEN a.item_id WHEN 'season' THEN sn.series_id END
    LEFT JOIN series sc ON sc.id = se.series_id`;

/** Condition over an activity row `a`: others may see it. */
export const VISIBLE_ACTIVITY_SQL = `${VISIBLE_PERSON_SQL} AND a.suppressed = 0
      AND CASE a.collection
        WHEN 'movie' THEN me.pending_review = 0
        WHEN 'videogame' THEN ge.pending_review = 0
        WHEN 'book' THEN be.pending_review = 0
        WHEN 'season' THEN sc.id IS NOT NULL AND sne.pending_review = 0 AND EXISTS (
          SELECT 1 FROM season c JOIN season_entry e ON e.season_id = c.id
          WHERE c.id = sn.id AND e.user_id = a.user_id AND ${USER_ORDERING_SQL}
        )
        WHEN 'series' THEN sc.id IS NOT NULL AND ${SERIES_PUBLISHED_SQL}
      END`;

export function activityRowsSql(profile: boolean): string {
  return `SELECT ${ACTIVITY_COLUMNS}
    FROM ${profile ? 'activity a' : 'follow f JOIN activity a ON a.user_id = f.followee_id'}
    ${ACTIVITY_JOINS}
    WHERE ${profile ? 'a.user_id = ?' : 'f.follower_id = ?'} AND a.day BETWEEN ? AND ? AND ${VISIBLE_ACTIVITY_SQL}
    ORDER BY a.day DESC, a.updated_at DESC, a.id DESC LIMIT ${ACTIVITY_DENSE_LIMIT + 1}`;
}
