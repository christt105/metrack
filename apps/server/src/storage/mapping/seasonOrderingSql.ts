/**
 * Condition over a season `c` joined to the user's season entry `e`: the season belongs to the ordering the user
 * follows for the series (`series_entry.tmdb_episode_group`, empty for the regular seasons). When the user's
 * ordering has no season rows for the series, the ordering of the series itself applies instead.
 */
export const USER_ORDERING_SQL = `c.episode_group = COALESCE(
  (SELECT COALESCE(o.tmdb_episode_group, '') FROM series_entry o
    WHERE o.user_id = e.user_id AND o.series_id = c.series_id
      AND EXISTS (
        SELECT 1 FROM season x
        WHERE x.series_id = o.series_id AND x.episode_group = COALESCE(o.tmdb_episode_group, '')
      )),
  (SELECT COALESCE(s.tmdb_episode_group, '') FROM series s WHERE s.id = c.series_id),
  '')`;

/** Condition over a season `c`: the season belongs to the ordering the series itself currently has. */
export const SERIES_ORDERING_SQL = `c.episode_group = COALESCE(
  (SELECT s.tmdb_episode_group FROM series s WHERE s.id = c.series_id), '')`;
