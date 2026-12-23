import type { ActivityCollection } from '@metrack/domain';
import { field, VISIBLE_PERSON_SQL } from './communitySql.js';
import { PUBLISHED_SEASON_SQL, visibleOwnerSql } from './entryVisibilitySql.js';
import { USER_ORDERING_SQL } from './seasonOrderingSql.js';

const PERSON_COLUMNS = 'u.id, u.name, u.handle, settings.public_avatar AS avatar';
const OPEN_REWATCH_SQL = `e.rewatches LIKE '%"finishedAt":null%'`;

/** The season entries of a user for a series `s`, one JSON array each, in the order `seasonsFromJson` reads. The cross
 * join starts from the few seasons of the series and not from every season of the user. */
const seasonsSql = (user: string): string => `(SELECT json_group_array(json_array(
      c.id, c.number, ${field('c', 'e', 'first_air_date')}, ${field('c', 'e', 'episode_count')},
      e.status, e.pending_review, e.watched_count, e.skipped_count,
      CASE WHEN ${OPEN_REWATCH_SQL} THEN e.rewatches END
    )) FROM season c CROSS JOIN season_entry e ON e.season_id = c.id AND e.user_id = ${user}
    WHERE c.series_id = s.id AND ${USER_ORDERING_SQL}) AS seasons`;

/** Binds the follower and the item id twice. */
export function friendEntriesSql(
  collection: Exclude<ActivityCollection, 'series' | 'season'>,
): string {
  return `WITH friend AS MATERIALIZED (${visibleOwnerSql(collection, 'follower', PERSON_COLUMNS)})
  SELECT friend.*, e.status, e.rating
  FROM friend JOIN ${collection}_entry e ON e.user_id = friend.id AND e.${collection}_id = ?
  ORDER BY friend.name COLLATE NOCASE, friend.id`;
}

/** Binds the follower and the item id twice. */
export function friendSeriesSql(collection: 'series' | 'season'): string {
  const series = collection === 'series' ? '?' : '(SELECT series_id FROM season WHERE id = ?)';
  return `WITH friend AS MATERIALIZED (${visibleOwnerSql(collection, 'follower', PERSON_COLUMNS)})
  SELECT friend.*, s.id AS series_id, s.next_episode_air_date, ${seasonsSql('friend.id')}
  FROM friend JOIN series s ON s.id = ${series}
  ORDER BY friend.name COLLATE NOCASE, friend.id`;
}

/** Binds the user id. */
export const CURRENT_SERIES_SQL = `WITH watching AS MATERIALIZED (
    SELECT DISTINCT u.id AS user_id, u.handle, c.series_id
    FROM user u JOIN user_setting settings ON settings.user_id = u.id
    JOIN season_entry e ON e.user_id = u.id JOIN season c ON c.id = e.season_id
    WHERE u.id = ? AND ${VISIBLE_PERSON_SQL} AND (e.status = 'in_progress' OR ${OPEN_REWATCH_SQL})
      AND ${PUBLISHED_SEASON_SQL}
  )
  SELECT watching.user_id, watching.handle, s.id AS series_id, s.next_episode_air_date,
    ${field('s', 'se', 'title')} AS title, ${field('s', 'se', 'cover')} AS cover,
    ${seasonsSql('watching.user_id')}
  FROM watching JOIN series s ON s.id = watching.series_id
  JOIN series_entry se ON se.user_id = watching.user_id AND se.series_id = s.id
  LEFT JOIN series_episode_entry w ON w.user_id = watching.user_id AND w.series_id = s.id
  ORDER BY w.last_activity_at DESC, s.id DESC`;

/** Each `episodes` is the list of numbers, the one of air dates and the one of ids. Binds a JSON list of season ids. */
export const SEASON_CATALOGS_SQL = `SELECT s.season_id, s.source, (
    SELECT json_array(
      json_group_array(json_extract(e.value, '$.number')),
      json_group_array(json_extract(e.value, '$.airDate')),
      json_group_array(json_extract(e.value, '$.tmdbId'))
    ) FROM json_each(s.episodes) e WHERE json_type(e.value, '$.number') IN ('integer', 'real')
  ) AS episodes
  FROM season_episodes s WHERE s.season_id IN (SELECT value FROM json_each(?)) AND s.complete = 1`;

/**
 * One row per request: `watched` lists, for each episode key of its season, 0 when it is not watched, 1 when it is
 * and the viewings themselves when they have to be looked at. Going by the keys of one season keeps a series of a
 * thousand watched episodes out of the answer. Binds the JSON object of keys by season id and the JSON list of
 * requests (user, series, season, dated).
 */
export const SEASON_WATCHES_SQL = `SELECT w.user_id, w.series_id, w.skipped, (
    SELECT '[' || group_concat(CASE
        WHEN k.viewings IS NULL THEN '0'
        WHEN json_extract(r.value, '$[3]') = 0 AND instr(k.viewings, '"abandonedAt"') = 0 THEN '1'
        ELSE k.viewings
      END) || ']'
    FROM (
      SELECT w.watched -> ('$."' || value || '"') AS viewings
      FROM json_each(?, '$."' || json_extract(r.value, '$[2]') || '"')
    ) k
  ) AS watched
  FROM json_each(?) r JOIN series_episode_entry w
    ON w.user_id = json_extract(r.value, '$[0]') AND w.series_id = json_extract(r.value, '$[1]')`;
