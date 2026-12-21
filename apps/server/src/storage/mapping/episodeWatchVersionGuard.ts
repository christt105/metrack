import type { SqlStatement } from './SqlStatement.js';

export function episodeWatchVersionGuard(
  userId: number,
  seriesId: number,
  version: number | null,
): SqlStatement {
  return {
    sql: '(SELECT write_version FROM series_episode_entry WHERE user_id = ? AND series_id = ?) IS ?',
    params: [userId, seriesId, version],
  };
}
