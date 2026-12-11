import type { TimeEntry } from '@metrack/domain';
import type { Row } from './Row.js';

export function timeEntryFromRow(row: Row): TimeEntry {
  return {
    id: Number(row.id),
    kind: row.kind === 'book' ? 'book' : 'videogame',
    itemId: Number(row.item_id),
    date: String(row.date),
    minutes: Number(row.minutes),
  };
}
