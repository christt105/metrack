import type { TimeEntry } from '../timeSpent/TimeEntry.js';

/**
 * The time entries of a game or book, oldest day first, with the item's stored total (`timeSpentMinutes`, null for no data). `unplacedMinutes` is set only for a game with Steam playtime snapshots: the minutes of Steam's total that neither the monthly rises nor the entries place, which is also the most a new entry may add. `undatedMinutes` is the part of the total that no day holds: for a game without snapshots or a book, the total minus the sum of its entries (editable); for a game with snapshots, what neither the monthly rises nor the entries place, the same as `unplacedMinutes` (read-only). It is null when the total is null.
 */
export interface TimeEntriesResponse {
  entries: TimeEntry[];
  totalMinutes: number | null;
  unplacedMinutes: number | null;
  undatedMinutes: number | null;
}
