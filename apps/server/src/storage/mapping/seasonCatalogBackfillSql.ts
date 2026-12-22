export const SELECT_CATALOG_CANDIDATES_SQL = `SELECT s.id AS season_id, s.series_id, s.number, s.episode_group, s.tmdb_season_number, s.episode_count, sr.tmdb_id AS series_tmdb_id
  FROM season s
  JOIN series sr ON sr.id = s.series_id
  LEFT JOIN season_episodes c ON c.season_id = s.id
  LEFT JOIN season_catalog_attempt a ON a.season_id = s.id
  WHERE sr.tmdb_id IS NOT NULL
    AND (c.season_id IS NULL OR c.complete = 0 OR c.refill IS NOT NULL)
    AND (a.attempted_at IS NULL OR a.attempted_at < ?)
    AND EXISTS (SELECT 1 FROM season_entry e WHERE e.season_id = s.id)
  ORDER BY
    EXISTS (SELECT 1 FROM season_entry e WHERE e.season_id = s.id AND (e.finished_at IS NOT NULL OR e.watched_count > 0)) DESC,
    (SELECT MAX(e.finished_at) FROM season_entry e WHERE e.season_id = s.id) DESC,
    s.id
  LIMIT ?`;

export const SELECT_ORDERING_USERS_SQL = `SELECT e.user_id FROM series_episode_entry e
  WHERE e.series_id = ?
    AND COALESCE(
      (SELECT COALESCE(o.tmdb_episode_group, '') FROM series_entry o
        WHERE o.user_id = e.user_id AND o.series_id = e.series_id
          AND EXISTS (
            SELECT 1 FROM season x
            WHERE x.series_id = o.series_id AND x.episode_group = COALESCE(o.tmdb_episode_group, '')
          )),
      '') = ?
  ORDER BY e.user_id`;

export const MARK_CATALOG_ATTEMPT_SQL =
  'INSERT OR REPLACE INTO season_catalog_attempt (season_id, attempted_at) VALUES (?, ?)';

export const CLEAR_CATALOG_ATTEMPT_SQL = 'DELETE FROM season_catalog_attempt WHERE season_id = ?';

export const UPDATE_SEASON_EPISODE_COUNT_SQL = 'UPDATE season SET episode_count = ? WHERE id = ?';

export const REKEY_WATCHES_SQL =
  'UPDATE series_episode_entry SET watched = ?, skipped = ?, write_version = write_version + 1 WHERE user_id = ? AND series_id = ?';
