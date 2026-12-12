const COLUMNS = 'id, kind, item_id, date, minutes';

export const LIST_TIME_ENTRIES_SQL = `SELECT ${COLUMNS} FROM time_entry
  WHERE user_id = ? ORDER BY kind, item_id, date`;

export const LIST_ITEM_TIME_ENTRIES_SQL = `SELECT ${COLUMNS} FROM time_entry
  WHERE user_id = ? AND kind = ? AND item_id = ? ORDER BY date`;

export const ADD_TIME_ENTRY_SQL = `INSERT INTO time_entry (user_id, kind, item_id, date, minutes)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (user_id, kind, item_id, date) DO UPDATE SET minutes = minutes + excluded.minutes`;

export const MERGE_TIME_ENTRY_SQL = `UPDATE time_entry SET minutes = minutes + ?
  WHERE user_id = ? AND kind = ? AND item_id = ? AND date = ? AND id <> ?`;

export const DELETE_MERGED_TIME_ENTRY_SQL = `DELETE FROM time_entry
  WHERE user_id = ? AND id = ? AND EXISTS (
    SELECT 1 FROM time_entry other
    WHERE other.user_id = time_entry.user_id AND other.kind = time_entry.kind
      AND other.item_id = time_entry.item_id AND other.date = ? AND other.id <> time_entry.id
  )`;

export const SET_TIME_ENTRY_SQL =
  'UPDATE time_entry SET date = ?, minutes = ? WHERE user_id = ? AND id = ?';

export const DELETE_TIME_ENTRY_SQL = 'DELETE FROM time_entry WHERE user_id = ? AND id = ?';

const NO_SNAPSHOTS = `NOT EXISTS (
    SELECT 1 FROM videogame_playtime_snapshot WHERE user_id = ? AND videogame_id = ?
  )`;

const ENTRIES_OF_ITEM = (kind: string): string =>
  `SELECT 1 FROM time_entry WHERE user_id = ? AND kind = '${kind}' AND item_id = ?`;

const SUM_OF_ITEM = (kind: string): string =>
  `SELECT COALESCE(SUM(minutes), 0) FROM time_entry WHERE user_id = ? AND kind = '${kind}' AND item_id = ?`;

export const STORED_ENTRY_MINUTES_SQL =
  'SELECT minutes FROM time_entry WHERE user_id = ? AND id = ?';

export function shiftGameTimeSql(delta: string): string {
  return `UPDATE videogame_entry SET time_spent_minutes = MAX(COALESCE(time_spent_minutes, 0) + ${delta}, 0)
  WHERE user_id = ? AND videogame_id = ? AND ${NO_SNAPSHOTS}`;
}

export function shiftBookTimeSql(delta: string): string {
  return `UPDATE book_entry SET time_spent_minutes = MAX(COALESCE(time_spent_minutes, 0) + ${delta}, 0)
  WHERE user_id = ? AND book_id = ?`;
}

export const SET_GAME_UNDATED_SQL = `UPDATE videogame_entry SET time_spent_minutes = ? + (${SUM_OF_ITEM('videogame')})
  WHERE user_id = ? AND videogame_id = ? AND ${NO_SNAPSHOTS}`;

export const SET_BOOK_UNDATED_SQL = `UPDATE book_entry SET time_spent_minutes = ? + (${SUM_OF_ITEM('book')})
  WHERE user_id = ? AND book_id = ?`;

export const CLEAR_EMPTY_GAME_TIME_SQL = `UPDATE videogame_entry SET time_spent_minutes = NULL
  WHERE user_id = ? AND videogame_id = ? AND time_spent_minutes = 0 AND NOT EXISTS (${ENTRIES_OF_ITEM('videogame')})
  AND ${NO_SNAPSHOTS}`;

export const CLEAR_EMPTY_BOOK_TIME_SQL = `UPDATE book_entry SET time_spent_minutes = NULL
  WHERE user_id = ? AND book_id = ? AND time_spent_minutes = 0 AND NOT EXISTS (${ENTRIES_OF_ITEM('book')})`;
