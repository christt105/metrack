import type { ActivityCollection } from '@metrack/domain';
import { USER_ORDERING_SQL } from './seasonOrderingSql.js';

const ENTRY_VERSION = "COALESCE(e.finished_at, '') || e.rewatches";

function versionSql(source: ActivityCollection): string {
  return source === 'series' ? 'e.write_version' : ENTRY_VERSION;
}

function tableOf(source: ActivityCollection): string {
  return source === 'series' ? 'series_episode_entry' : `${source}_entry`;
}

export function datedEntriesSql(source: ActivityCollection): string {
  const key = `e.${source}_id`;
  const mentions = (column: string) =>
    `EXISTS (SELECT 1 FROM json_each(?2) d WHERE instr(${column}, d.value) > 0)`;
  const columns =
    source === 'series' ? "NULL AS finished_at, '[]' AS rewatches" : 'e.finished_at, e.rewatches';
  const dated =
    source === 'series'
      ? mentions('e.watched')
      : `(e.finished_at IN (SELECT value FROM json_each(?2)) OR (e.rewatches <> '[]' AND ${mentions('e.rewatches')}))`;
  return `SELECT ${key} AS id, ${versionSql(source)} AS version, ${columns}
    FROM ${tableOf(source)} e${source === 'season' ? ' JOIN season c ON c.id = e.season_id' : ''}
    WHERE e.user_id = ?1 AND ${key} > ?3 AND ${dated}${source === 'season' ? ` AND ${USER_ORDERING_SQL}` : ''}
    ORDER BY ${key} LIMIT ?4`;
}

export function missingActivitySql(source: ActivityCollection, dryRun: boolean): string {
  const current = `(SELECT ${versionSql(source)} FROM ${tableOf(source)} e
    WHERE e.user_id = ?1 AND e.${source}_id = r.value ->> 'sourceId') = r.value ->> 'sourceVersion'`;
  if (dryRun) {
    return `SELECT r.key FROM json_each(?2) r WHERE ${current} AND NOT EXISTS (
      SELECT 1 FROM activity a WHERE a.user_id = ?1 AND a.kind = r.value ->> 'kind'
        AND a.collection = r.value ->> 'collection' AND a.item_id = r.value ->> 'itemId' AND a.day = r.value ->> 'day')`;
  }
  return `INSERT INTO activity (user_id, kind, collection, item_id, day, episode_count, episodes, updated_at)
    SELECT ?1, r.value ->> 'kind', r.value ->> 'collection', r.value ->> 'itemId', r.value ->> 'day',
      r.value ->> 'episodeCount', r.value -> 'episodes', r.value ->> 'updatedAt'
    FROM json_each(?2) r WHERE ${current}
    ON CONFLICT (user_id, kind, collection, item_id, day) DO NOTHING RETURNING id`;
}
