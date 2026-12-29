/**
 * The ordering a user follows for a series (`series_entry.tmdb_episode_group`, empty for the regular seasons),
 * given the SQL of both ids. When the user's ordering has no season rows for the series, the regular seasons apply
 * instead. The group the series suggests is only a default for whoever adds the series, so it is never read here.
 */
export function userOrderingSql(userId: string, seriesId: string): string {
  return `COALESCE(
  (SELECT COALESCE(o.tmdb_episode_group, '') FROM series_entry o
    WHERE o.user_id = ${userId} AND o.series_id = ${seriesId}
      AND EXISTS (
        SELECT 1 FROM season x
        WHERE x.series_id = o.series_id AND x.episode_group = COALESCE(o.tmdb_episode_group, '')
      )),
  '')`;
}

/**
 * Condition over a season `c` joined to the user's season entry `e`: the season belongs to the ordering the user
 * follows for the series.
 */
export const USER_ORDERING_SQL = `c.episode_group = ${userOrderingSql('e.user_id', 'c.series_id')}`;
