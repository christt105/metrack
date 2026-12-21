import type { ActivityChange, ActivityCollection } from '@metrack/domain';
import type { ActivityRecording } from '../../community/ActivityRecording.js';
import type { SqlStatement } from './SqlStatement.js';

export function activityWrites(
  userId: number,
  collection: ActivityCollection,
  itemId: number | undefined,
  recording: ActivityRecording | undefined,
  guard?: SqlStatement,
): SqlStatement[] {
  if (!recording || recording.changes.length === 0) return [];
  const { changes, updatedAt } = recording;
  if (itemId === undefined) {
    return upsert(userId, collection, changes, updatedAt, {
      sql: `(SELECT ${collection}_id FROM ${collection}_entry WHERE rowid = last_insert_rowid())`,
      params: [],
    });
  }
  const guarded = guard ? ` AND ${guard.sql}` : '';
  return [
    ...changes.flatMap(({ kind, day, value, updateOnly, keepForUndo }) => {
      const match = 'user_id = ? AND collection = ? AND item_id = ? AND kind = ?';
      const params = [userId, collection, itemId, kind];
      if (value === null) {
        const command = keepForUndo ? 'UPDATE activity SET suppressed = 1' : 'DELETE FROM activity';
        return [
          {
            sql: `${command} WHERE ${match}${day === null ? '' : ' AND day = ?'}${guarded}`,
            params: [...params, ...(day === null ? [] : [day]), ...(guard?.params ?? [])],
          },
        ];
      }
      if (!updateOnly) return [];
      return [
        {
          sql: `UPDATE activity SET updated_at = ?, episode_count = ?, episodes = ?, suppressed = 0 WHERE ${match} AND day = ?${guarded}`,
          params: [
            updatedAt,
            value.episodeCount,
            JSON.stringify(value.episodes),
            ...params,
            day,
            ...(guard?.params ?? []),
          ],
        },
      ];
    }),
    ...upsert(userId, collection, changes, updatedAt, { sql: '?', params: [itemId] }, guard),
  ];
}

function upsert(
  userId: number,
  collection: ActivityCollection,
  changes: readonly ActivityChange[],
  updatedAt: string,
  item: SqlStatement,
  guard?: SqlStatement,
): SqlStatement[] {
  const values = changes.flatMap(({ kind, day, value, updateOnly }) =>
    value === null || updateOnly ? [] : [[kind, day, value.episodeCount, value.episodes]],
  );
  if (values.length === 0) return [];
  return [
    {
      sql: `INSERT INTO activity (user_id, collection, item_id, updated_at, kind, day, episode_count, episodes)
      SELECT ?, ?, ${item.sql}, ?, value ->> 0, value ->> 1, value ->> 2, value -> 3
      FROM json_each(?) WHERE ${guard?.sql ?? 'true'}
      ON CONFLICT (user_id, kind, collection, item_id, day) DO UPDATE SET
        updated_at = excluded.updated_at, episode_count = excluded.episode_count, episodes = excluded.episodes,
        suppressed = 0`,
      params: [
        userId,
        collection,
        ...item.params,
        updatedAt,
        JSON.stringify(values),
        ...(guard?.params ?? []),
      ],
    },
  ];
}
