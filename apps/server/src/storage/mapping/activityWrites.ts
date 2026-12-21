import type { ActivityChange, ActivityCollection } from '@metrack/domain';
import type { ActivityRecording } from '../../community/ActivityRecording.js';
import type { SqlStatement } from './SqlStatement.js';

export function activityWrites(
  userId: number,
  collection: ActivityCollection,
  itemId: number | undefined,
  recording: ActivityRecording | undefined,
): SqlStatement[] {
  if (!recording || recording.changes.length === 0) return [];
  const { changes, updatedAt } = recording;
  if (itemId === undefined) {
    return upsert(userId, collection, changes, updatedAt, {
      sql: `(SELECT ${collection}_id FROM ${collection}_entry WHERE rowid = last_insert_rowid())`,
      params: [],
    });
  }
  return [
    ...changes.flatMap(({ kind, day, value, updateOnly }) => {
      const match = 'user_id = ? AND collection = ? AND item_id = ? AND kind = ?';
      const params = [userId, collection, itemId, kind];
      if (value === null) {
        return [
          {
            sql: `DELETE FROM activity WHERE ${match}${day === null ? '' : ' AND day = ?'}`,
            params: [...params, ...(day === null ? [] : [day])],
          },
        ];
      }
      if (!updateOnly) return [];
      return [
        {
          sql: `UPDATE activity SET updated_at = ?, episode_count = ?, episodes = ? WHERE ${match} AND day = ?`,
          params: [updatedAt, value.episodeCount, JSON.stringify(value.episodes), ...params, day],
        },
      ];
    }),
    ...upsert(userId, collection, changes, updatedAt, { sql: '?', params: [itemId] }),
  ];
}

function upsert(
  userId: number,
  collection: ActivityCollection,
  changes: readonly ActivityChange[],
  updatedAt: string,
  item: SqlStatement,
): SqlStatement[] {
  const values = changes.flatMap(({ kind, day, value, updateOnly }) =>
    value === null || updateOnly ? [] : [[kind, day, value.episodeCount, value.episodes]],
  );
  if (values.length === 0) return [];
  return [
    {
      sql: `INSERT INTO activity (user_id, collection, item_id, updated_at, kind, day, episode_count, episodes)
      SELECT ?, ?, ${item.sql}, ?, value ->> 0, value ->> 1, value ->> 2, value -> 3
      FROM json_each(?) WHERE true
      ON CONFLICT (user_id, kind, collection, item_id, day) DO UPDATE SET
        updated_at = excluded.updated_at, episode_count = excluded.episode_count, episodes = excluded.episodes`,
      params: [userId, collection, ...item.params, updatedAt, JSON.stringify(values)],
    },
  ];
}
