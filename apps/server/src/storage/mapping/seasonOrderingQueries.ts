import { USER_ORDERING_SQL } from './seasonOrderingSql.js';

export const ORDERINGS_IN_USE_SQL =
  "SELECT DISTINCT COALESCE(tmdb_episode_group, '') AS episode_group FROM series_entry WHERE series_id = ?";

export const OTHER_ORDERING_NOTICES_SQL = `SELECT c.episode_group AS episode_group,
    SUM(CASE WHEN e.rating IS NOT NULL THEN 1 ELSE 0 END) AS ratings,
    SUM(CASE WHEN e.review IS NOT NULL THEN 1 ELSE 0 END) AS reviews,
    SUM(json_array_length(e.tags)) AS tags
  FROM season_entry e JOIN season c ON c.id = e.season_id
  WHERE e.user_id = ? AND c.series_id = ? AND NOT (${USER_ORDERING_SQL})
  GROUP BY c.episode_group
  HAVING ratings + reviews + tags > 0
  ORDER BY c.episode_group`;
