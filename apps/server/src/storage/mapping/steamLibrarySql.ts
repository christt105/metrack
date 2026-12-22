export const RAISE_ENTRY_SQL = `UPDATE videogame_entry SET
  time_spent_minutes = CASE WHEN ? > COALESCE(time_spent_minutes, 0) THEN ? ELSE time_spent_minutes END,
  last_played_at = COALESCE(?, last_played_at)
  WHERE user_id = ? AND videogame_id = ?`;

export const ADD_DAY_RISE_SQL = `INSERT INTO videogame_playtime_day (user_id, videogame_id, day, minutes)
  SELECT user_id, videogame_id, ?, ? - time_spent_minutes FROM videogame_entry
  WHERE user_id = ? AND videogame_id = ? AND time_spent_minutes IS NOT NULL AND ? > time_spent_minutes
  ON CONFLICT (user_id, videogame_id, day) DO UPDATE SET minutes = minutes + excluded.minutes`;

export const LIST_DAYS_SQL = `SELECT videogame_id, day, minutes FROM videogame_playtime_day
  WHERE user_id = ? ORDER BY videogame_id, day`;

export const UPSERT_SNAPSHOT_SQL = `INSERT INTO videogame_playtime_snapshot (user_id, videogame_id, month, minutes, recorded_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (user_id, videogame_id, month) DO UPDATE SET
    minutes = excluded.minutes,
    recorded_at = excluded.recorded_at
  WHERE minutes <> excluded.minutes`;

export const LIST_SNAPSHOTS_SQL = `SELECT videogame_id, month, minutes, recorded_at FROM videogame_playtime_snapshot
  WHERE user_id = ? ORDER BY videogame_id, month`;

export const GAME_SNAPSHOTS_SQL = `SELECT videogame_id, month, minutes, recorded_at FROM videogame_playtime_snapshot
  WHERE user_id = ? AND videogame_id = ? ORDER BY month`;

export const MONTH_SNAPSHOTS_SQL = `SELECT videogame_id, minutes FROM videogame_playtime_snapshot
  WHERE user_id = ? AND month = ?`;

export const DUE_USERS_SQL = `SELECT s.user_id FROM user_setting s
  JOIN user u ON u.id = s.user_id
  LEFT JOIN steam_refresh r ON r.user_id = s.user_id
  WHERE s.steam_id IS NOT NULL AND u.deletion_requested_at IS NULL AND (r.refreshed_at IS NULL OR r.refreshed_at < ?)
  ORDER BY COALESCE(r.refreshed_at, ''), s.user_id LIMIT ?`;

export const MARK_REFRESHED_SQL =
  'INSERT OR REPLACE INTO steam_refresh (user_id, refreshed_at) VALUES (?, ?)';

export const ACHIEVEMENTS_BACKLOG_SQL = `SELECT e.user_id, e.videogame_id, v.steam_appid, s.steam_id,
    e.achievements_unlocked, e.achievements_total, e.achievements_last_unlocked_at, e.achievement_unlocks
  FROM videogame_entry e
  JOIN videogame v ON v.id = e.videogame_id
  JOIN user_setting s ON s.user_id = e.user_id
  JOIN user u ON u.id = e.user_id
  WHERE v.steam_appid IS NOT NULL AND e.parent_id IS NULL AND s.steam_id IS NOT NULL AND u.deletion_requested_at IS NULL
    AND (
      e.achievements_checked_at IS NULL
      OR e.last_played_at > e.achievements_checked_at
      OR (
        e.achievement_unlocks IS NULL
        AND (e.achievements_total IS NULL OR e.achievements_total > 0)
        AND e.achievements_checked_at < ?
      )
    )
  ORDER BY e.last_played_at IS NULL, e.last_played_at DESC, e.user_id, e.videogame_id
  LIMIT ?`;
