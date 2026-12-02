export const NEXT_EPISODE_SQL = `UPDATE series SET next_episode_season = ?, next_episode_number = ?, next_episode_air_date = ?,
  next_episode_name = ?, next_episode_checked_at = ?, owner_id = NULL WHERE id = ?`;
