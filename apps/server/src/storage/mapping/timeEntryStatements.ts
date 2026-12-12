import type { TimeEntry, TimeEntryKind } from '@metrack/domain';
import type { SqlStatement } from './SqlStatement.js';
import {
  ADD_TIME_ENTRY_SQL,
  CLEAR_EMPTY_BOOK_TIME_SQL,
  CLEAR_EMPTY_GAME_TIME_SQL,
  DELETE_MERGED_TIME_ENTRY_SQL,
  DELETE_TIME_ENTRY_SQL,
  MERGE_TIME_ENTRY_SQL,
  SET_BOOK_UNDATED_SQL,
  SET_GAME_UNDATED_SQL,
  SET_TIME_ENTRY_SQL,
  STORED_ENTRY_MINUTES_SQL,
  shiftBookTimeSql,
  shiftGameTimeSql,
} from './timeEntrySql.js';

type Param = string | number;

function shiftTime(
  userId: number,
  kind: TimeEntryKind,
  itemId: number,
  delta: string,
  deltaParams: readonly Param[],
): SqlStatement {
  return kind === 'videogame'
    ? {
        sql: shiftGameTimeSql(delta),
        params: [...deltaParams, userId, itemId, userId, itemId],
      }
    : { sql: shiftBookTimeSql(delta), params: [...deltaParams, userId, itemId] };
}

function clearEmptyTime(userId: number, kind: TimeEntryKind, itemId: number): SqlStatement {
  return kind === 'videogame'
    ? {
        sql: CLEAR_EMPTY_GAME_TIME_SQL,
        params: [userId, itemId, userId, itemId, userId, itemId],
      }
    : { sql: CLEAR_EMPTY_BOOK_TIME_SQL, params: [userId, itemId, userId, itemId] };
}

/**
 * The statements, in order, of the time entry writes of `TimeEntryRepository`. Each shifts the item's total by what
 * the entry write adds or takes away, so the part of the total that no entry holds stays as it was, and leaves it
 * null once nothing is left.
 */
export const timeEntryStatements = {
  add(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    date: string,
    minutes: number,
  ): SqlStatement[] {
    return [
      shiftTime(userId, kind, itemId, '?', [minutes]),
      { sql: ADD_TIME_ENTRY_SQL, params: [userId, kind, itemId, date, minutes] },
    ];
  },

  update(userId: number, entry: TimeEntry): SqlStatement[] {
    const { id, kind, itemId, date, minutes } = entry;
    return [
      shiftTime(userId, kind, itemId, `(? - (${STORED_ENTRY_MINUTES_SQL}))`, [minutes, userId, id]),
      { sql: MERGE_TIME_ENTRY_SQL, params: [minutes, userId, kind, itemId, date, id] },
      { sql: DELETE_MERGED_TIME_ENTRY_SQL, params: [userId, id, date] },
      { sql: SET_TIME_ENTRY_SQL, params: [date, minutes, userId, id] },
    ];
  },

  delete(userId: number, entry: Pick<TimeEntry, 'id' | 'kind' | 'itemId'>): SqlStatement[] {
    return [
      shiftTime(userId, entry.kind, entry.itemId, `(0 - (${STORED_ENTRY_MINUTES_SQL}))`, [
        userId,
        entry.id,
      ]),
      { sql: DELETE_TIME_ENTRY_SQL, params: [userId, entry.id] },
      clearEmptyTime(userId, entry.kind, entry.itemId),
    ];
  },

  setUndated(userId: number, kind: TimeEntryKind, itemId: number, minutes: number): SqlStatement[] {
    return [
      kind === 'videogame'
        ? {
            sql: SET_GAME_UNDATED_SQL,
            params: [minutes, userId, itemId, userId, itemId, userId, itemId],
          }
        : { sql: SET_BOOK_UNDATED_SQL, params: [minutes, userId, itemId, userId, itemId] },
      clearEmptyTime(userId, kind, itemId),
    ];
  },
};
