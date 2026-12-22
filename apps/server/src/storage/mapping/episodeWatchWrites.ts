import type { EpisodeWatches, SeasonEntryUpdate } from '@metrack/domain';
import type { EpisodeWatchWriteOptions } from '../repositories/EpisodeWatchWriteOptions.js';
import { activityWrites } from './activityWrites.js';
import { episodeWatchVersionGuard } from './episodeWatchVersionGuard.js';
import { UPDATE_TRACKING_SQL } from './episodeWatchesSql.js';
import { seasonEntryUpdateParams } from './seasonEntryUpdateParams.js';
import type { SqlStatement } from './SqlStatement.js';

export function episodeWatchWrites(
  userId: number,
  seriesId: number,
  watched: EpisodeWatches,
  seasons: readonly SeasonEntryUpdate[],
  skipped: readonly string[] | undefined,
  activityAt: string | undefined,
  {
    expectedVersion,
    activity = [],
    positions,
    pendingReviewSeasonIds = [],
  }: EpisodeWatchWriteOptions,
): SqlStatement[] {
  const guard =
    expectedVersion === undefined
      ? undefined
      : episodeWatchVersionGuard(userId, seriesId, expectedVersion);
  const columns = ['user_id', 'series_id', 'watched', 'last_activity_at'];
  const values = [userId, seriesId, JSON.stringify(watched), activityAt ?? null];
  const updates = [
    'watched = excluded.watched',
    'last_activity_at = COALESCE(excluded.last_activity_at, last_activity_at)',
    'write_version = write_version + 1',
  ];
  if (skipped !== undefined) {
    columns.push('skipped');
    values.push(JSON.stringify(skipped));
    updates.push('skipped = excluded.skipped');
  }
  if (positions !== undefined) {
    columns.push('episode_positions');
    values.push(JSON.stringify(positions));
    updates.push('episode_positions = excluded.episode_positions');
  }
  return [
    ...(pendingReviewSeasonIds.length > 0
      ? [
          {
            sql: `UPDATE season_entry SET pending_review = 1
            WHERE user_id = ? AND season_id IN (SELECT value FROM json_each(?))
              AND pending_review = 0${guard ? ` AND ${guard.sql}` : ''}`,
            params: [userId, JSON.stringify(pendingReviewSeasonIds), ...(guard?.params ?? [])],
          },
        ]
      : []),
    ...seasons.map((update) => ({
      sql: `${UPDATE_TRACKING_SQL}${guard ? ` AND ${guard.sql}` : ''}`,
      params: [...seasonEntryUpdateParams(userId, update), ...(guard?.params ?? [])],
    })),
    ...activity.flatMap((recording) =>
      activityWrites(userId, 'season', recording.seasonId, recording, guard),
    ),
    {
      sql: `INSERT INTO series_episode_entry (${columns.join(', ')})
        SELECT ${values.map(() => '?').join(', ')} WHERE ${guard?.sql ?? 'true'}
        ON CONFLICT (user_id, series_id) DO UPDATE SET ${updates.join(', ')}`,
      params: [...values, ...(guard?.params ?? [])],
    },
  ];
}
