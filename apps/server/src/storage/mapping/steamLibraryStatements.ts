import type { SqlValue } from './SqlValue.js';
import type { SteamLibraryUpdate } from '../repositories/SteamLibraryUpdate.js';
import { RAISE_ENTRY_SQL, UPSERT_SNAPSHOT_SQL } from './steamLibrarySql.js';

/** The statements, in order, that write the updates and their month's snapshots. */
export function steamLibraryStatements(
  userId: number,
  updates: readonly SteamLibraryUpdate[],
  at: string,
): { sql: string; params: SqlValue[] }[] {
  const month = at.slice(0, 7);
  const statements: { sql: string; params: SqlValue[] }[] = [];
  for (const update of updates) {
    if (update.entry) {
      statements.push({
        sql: RAISE_ENTRY_SQL,
        params: [update.minutes, update.minutes, update.lastPlayedAt, userId, update.videogameId],
      });
    }
    if (update.snapshot && update.minutes > 0) {
      statements.push({
        sql: UPSERT_SNAPSHOT_SQL,
        params: [userId, update.videogameId, month, update.minutes, at],
      });
    }
  }
  return statements;
}
