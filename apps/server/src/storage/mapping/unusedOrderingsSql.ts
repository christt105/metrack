/**
 * Deletes every season of up to `?` orderings of a series that no user follows and where no user has a season
 * entry, even an empty one. The regular seasons (empty `episode_group`) are never touched. Selection and deletion
 * are one statement, so an entry written meanwhile either keeps its ordering whole or lands after it is gone.
 * Answers one row per deleted season.
 */
export const DELETE_UNUSED_ORDERINGS_SQL = `DELETE FROM season
  WHERE episode_group <> '' AND (series_id, episode_group) IN (
    SELECT s.series_id, s.episode_group FROM season s
    WHERE s.episode_group <> ''
      AND NOT EXISTS (
        SELECT 1 FROM series_entry o
        WHERE o.series_id = s.series_id AND COALESCE(o.tmdb_episode_group, '') = s.episode_group
      )
      AND NOT EXISTS (
        SELECT 1 FROM season_entry e JOIN season x ON x.id = e.season_id
        WHERE x.series_id = s.series_id AND x.episode_group = s.episode_group
      )
    GROUP BY s.series_id, s.episode_group
    ORDER BY s.series_id, s.episode_group
    LIMIT ?
  )
  RETURNING series_id, episode_group`;

/** Removes the sent alerts of seasons that no longer exist. */
export const DELETE_ORPHAN_SEASON_ALERTS_SQL = `DELETE FROM release_alert
  WHERE subject_type = 'season' AND NOT EXISTS (SELECT 1 FROM season WHERE season.id = release_alert.subject_id)`;
