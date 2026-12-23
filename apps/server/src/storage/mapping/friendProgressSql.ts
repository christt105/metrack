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
      e.status, e.pending_review, e.watched_count, e.skipped_count, e.finished_at,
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
    w.last_activity_at, ${seasonsSql('watching.user_id')}
  FROM watching JOIN series s ON s.id = watching.series_id
  JOIN series_entry se ON se.user_id = watching.user_id AND se.series_id = s.id
  LEFT JOIN series_episode_entry w ON w.user_id = watching.user_id AND w.series_id = s.id`;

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

/** The latest finish among the viewings of one episode that were not abandoned; only several need a walk. */
const viewedOnSql = (viewings: string): string => `CASE
    WHEN json_array_length(${viewings}) = 1 AND json_type(${viewings}, '$[0]') = 'object'
      AND json_type(${viewings}, '$[0].abandonedAt') IS NULL
      THEN json_extract(${viewings}, '$[0].finishedAt')
    WHEN json_array_length(${viewings}) > 0 THEN (
      SELECT MAX(CASE
        WHEN v.type = 'text' THEN v.value
        WHEN json_type(v.value, '$.abandonedAt') IS NULL THEN json_extract(v.value, '$.finishedAt')
      END) FROM json_each(${viewings}) v
    )
  END`;

/**
 * One row per request, with the episodes of the season and someone's viewings of them in a single walk. `season` is
 * the day of the latest viewing and, when asked for and as JSON text, the lists `SEASON_CATALOGS_SQL` gives and the
 * viewings as `SEASON_WATCHES_SQL` gives them. Binds the JSON list of requests (user, series, season, season number, listed,
 * dated, whole series).
 */
export const VIEWED_SEASONS_SQL = `WITH request AS MATERIALIZED (
    SELECT key AS position, json_extract(value, '$[0]') AS user_id, json_extract(value, '$[1]') AS series_id,
      json_extract(value, '$[2]') AS season_id, json_extract(value, '$[3]') AS number,
      json_extract(value, '$[4]') AS listed, json_extract(value, '$[5]') AS dated,
      json_extract(value, '$[6]') AS whole
    FROM json_each(?)
  )
  SELECT r.series_id, r.season_id, c.source, w.skipped, (
      SELECT json_array(
        MAX(${viewedOnSql('k.viewings')}),
        CASE WHEN r.listed THEN json_array(
          json_group_array(k.number), json_group_array(k.air_date), json_group_array(k.tmdb_id)
        ) || '' END,
        CASE WHEN r.listed THEN '[' || group_concat(CASE
          WHEN k.viewings IS NULL THEN '0'
          WHEN r.dated = 0 AND instr(k.viewings, '"abandonedAt"') = 0 THEN '1'
          ELSE k.viewings
        END) || ']' END
      )
      FROM (
        SELECT json_extract(e.value, '$.number') AS number, json_extract(e.value, '$.airDate') AS air_date,
          json_extract(e.value, '$.tmdbId') AS tmdb_id,
          w.watched -> ('$."' || COALESCE(json_extract(e.value, '$.tmdbId'),
            's' || r.number || 'e' || json_extract(e.value, '$.number')) || '"') AS viewings
        FROM json_each(c.episodes) e WHERE json_type(e.value, '$.number') IN ('integer', 'real')
      ) k
    ) AS season,
    CASE WHEN c.season_id IS NULL AND r.whole THEN (
      SELECT MAX(${viewedOnSql('a.value')}) FROM json_each(w.watched) a
    ) END AS viewed_on
  FROM request r
  LEFT JOIN series_episode_entry w ON w.user_id = r.user_id AND w.series_id = r.series_id
  LEFT JOIN season_episodes c ON c.season_id = r.season_id AND c.complete = 1
  ORDER BY r.position`;
