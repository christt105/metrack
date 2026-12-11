import type { TimeEntry, TimeEntryKind } from '@metrack/domain';
import type { SqlStatement } from './SqlStatement.js';
import {
  ADD_TIME_ENTRY_SQL,
  DELETE_MERGED_TIME_ENTRY_SQL,
  DELETE_TIME_ENTRY_SQL,
  MERGE_TIME_ENTRY_SQL,
  SET_TIME_ENTRY_SQL,
  SYNC_BOOK_TIME_SQL,
  SYNC_GAME_TIME_SQL,
} from './timeEntrySql.js';

function syncTime(userId: number, kind: TimeEntryKind, itemId: number): SqlStatement {
  return kind === 'videogame'
    ? { sql: SYNC_GAME_TIME_SQL, params: [userId, itemId, userId, itemId, userId, itemId] }
    : { sql: SYNC_BOOK_TIME_SQL, params: [userId, itemId, userId, itemId] };
}

/** The statements, in order, of the time entry writes of `TimeEntryRepository`, each ending with the item's total. */
export const timeEntryStatements = {
  add(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    date: string,
    minutes: number,
  ): SqlStatement[] {
    return [
      { sql: ADD_TIME_ENTRY_SQL, params: [userId, kind, itemId, date, minutes] },
      syncTime(userId, kind, itemId),
    ];
  },

  update(userId: number, entry: TimeEntry): SqlStatement[] {
    const { id, kind, itemId, date, minutes } = entry;
    return [
      { sql: MERGE_TIME_ENTRY_SQL, params: [minutes, userId, kind, itemId, date, id] },
      { sql: DELETE_MERGED_TIME_ENTRY_SQL, params: [userId, id, date] },
      { sql: SET_TIME_ENTRY_SQL, params: [date, minutes, userId, id] },
      syncTime(userId, kind, itemId),
    ];
  },

  delete(userId: number, entry: Pick<TimeEntry, 'id' | 'kind' | 'itemId'>): SqlStatement[] {
    return [
      { sql: DELETE_TIME_ENTRY_SQL, params: [userId, entry.id] },
      syncTime(userId, entry.kind, entry.itemId),
    ];
  },
};
