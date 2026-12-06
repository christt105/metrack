import type { Book } from '../Book.js';
import type { Videogame } from '../Videogame.js';
import { tallyTimeSpent } from './tallyTimeSpent.js';
import type { TimeSpent } from './TimeSpent.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

/** The minutes a user typed in for a game or book, placed in the year the item finished, by `yearOf` (the calendar year by default). */
export function manualTimeSpent(
  item: Pick<Videogame | Book, 'timeSpentMinutes' | 'finishedAt'>,
  yearOf: YearOf = yearOfDate,
): TimeSpent | null {
  if (item.timeSpentMinutes === null) return null;
  return tallyTimeSpent([{ year: yearOf(item.finishedAt), minutes: item.timeSpentMinutes }]);
}
