export const RAISE_ENTRY_SQL = `UPDATE videogame_entry SET
  time_spent_minutes = CASE WHEN ? > COALESCE(time_spent_minutes, 0) THEN ? ELSE time_spent_minutes END,
  last_played_at = COALESCE(?, last_played_at)
  WHERE user_id = ? AND videogame_id = ?`;

export const UPSERT_SNAPSHOT_SQL = `INSERT INTO videogame_playtime_snapshot (user_id, videogame_id, month, minutes, recorded_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (user_id, videogame_id, month) DO UPDATE SET
    minutes = excluded.minutes,
    recorded_at = excluded.recorded_at
  WHERE minutes <> excluded.minutes`;

export const LIST_SNAPSHOTS_SQL = `SELECT videogame_id, month, minutes, recorded_at FROM videogame_playtime_snapshot
  WHERE user_id = ? ORDER BY videogame_id, month`;

export const DUE_USERS_SQL = `SELECT s.user_id FROM user_setting s
  JOIN user u ON u.id = s.user_id
  LEFT JOIN steam_refresh r ON r.user_id = s.user_id
  WHERE s.steam_id IS NOT NULL AND u.deletion_requested_at IS NULL AND (r.refreshed_at IS NULL OR r.refreshed_at < ?)
  ORDER BY COALESCE(r.refreshed_at, ''), s.user_id LIMIT ?`;

export const MARK_REFRESHED_SQL =
  'INSERT OR REPLACE INTO steam_refresh (user_id, refreshed_at) VALUES (?, ?)';
