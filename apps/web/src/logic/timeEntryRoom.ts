import type { TimeEntriesResponse, TimeEntry } from '@metrack/domain';

/**
 * The most minutes a new entry, or the given entry once edited, may hold. Null when nothing but the general cap
 * applies (not a Steam game); a Steam game allows what is still unplaced, plus the entry's own minutes when editing.
 */
export function timeEntryRoom(response: TimeEntriesResponse, editing?: TimeEntry): number | null {
  if (response.unplacedMinutes === null) return null;
  return response.unplacedMinutes + (editing?.minutes ?? 0);
}
