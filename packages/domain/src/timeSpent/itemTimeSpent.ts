import type { Book } from '../Book.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from '../wrapped/WrappedPlaytime.js';
import { placeTimeSpent } from './placeTimeSpent.js';
import type { TimeEntry } from './TimeEntry.js';
import type { TimeSpent } from './TimeSpent.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

/** The minutes of a game or book with their split by year, from its Steam playtime snapshots (empty for a book) and its time entries; see `placeTimeSpent`. */
export function itemTimeSpent(
  item: Pick<Videogame | Book, 'timeSpentMinutes' | 'finishedAt'>,
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  entries: readonly Pick<TimeEntry, 'date' | 'minutes'>[],
  yearOf: YearOf = yearOfDate,
): TimeSpent | null {
  return placeTimeSpent(item, playtime, entries, yearOf).timeSpent;
}
