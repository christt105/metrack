import type { Book } from '../Book.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from '../wrapped/WrappedPlaytime.js';
import { MAX_TIME_SPENT_MINUTES } from './MAX_TIME_SPENT_MINUTES.js';
import { snapshotRises } from './snapshotRises.js';
import { tallyTimeSpent } from './tallyTimeSpent.js';
import type { TimedViewing } from './TimedViewing.js';
import type { TimeEntry } from './TimeEntry.js';
import type { TimePlacement } from './TimePlacement.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

function sum(parts: readonly { minutes: number }[]): number {
  return parts.reduce((total, part) => total + part.minutes, 0);
}

/**
 * Splits the time of a game or book by year, with `yearOf` (the calendar year by default). A game with monthly Steam playtime snapshots keeps its stored total, which is Steam's: the rises of the snapshots are placed as `snapshotRises` says (none when they add up to more than the total), and the time entries place what the rises leave, oldest day first, never more than that. Without snapshots the total is the stored one, or the sum of the entries when greater, and each entry goes to the year of its day; the rest of the total, the undated time, goes with what nothing places to the year the item finished, or to no year. Without entries a game is placed as `gameTimeSpent` places it and a book as `manualTimeSpent` does.
 */
export function placeTimeSpent(
  item: Pick<Videogame | Book, 'timeSpentMinutes' | 'finishedAt'>,
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  entries: readonly Pick<TimeEntry, 'date' | 'minutes'>[],
  yearOf: YearOf = yearOfDate,
): TimePlacement {
  const steam = playtime.length > 0;
  const stored = item.timeSpentMinutes ?? 0;
  const total = steam ? stored : Math.max(stored, sum(entries));
  const rises = snapshotRises(playtime, yearOf);
  const explained = sum(rises) <= total ? rises : [];
  const room = total - sum(explained);
  const placed: TimedViewing[] = [];
  let left = room;
  for (const entry of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const minutes = Math.min(entry.minutes, left);
    if (minutes <= 0) break;
    placed.push({ year: yearOf(entry.date), minutes });
    left -= minutes;
  }
  return {
    timeSpent: tallyTimeSpent([
      ...explained,
      ...placed,
      { year: yearOf(item.finishedAt), minutes: left },
    ]),
    steam,
    entryLimitMinutes: steam ? room : MAX_TIME_SPENT_MINUTES,
    unplacedMinutes: left,
  };
}
