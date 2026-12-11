import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from '../wrapped/WrappedPlaytime.js';
import { manualTimeSpent } from './manualTimeSpent.js';
import { tallyTimeSpent } from './tallyTimeSpent.js';
import type { TimedViewing } from './TimedViewing.js';
import type { TimeSpent } from './TimeSpent.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5, 7));
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
}

/**
 * The minutes of a game, placed by year with its monthly Steam playtime snapshots. Each rise of a snapshot over the highest one before it was played after the previous snapshot's month and by the end of its own, so it goes to that year when those months fall in one year by `yearOf` (the calendar year by default); a drop is never placed. The rest of `timeSpentMinutes` (what was played before the first snapshot, rises whose months span two years and minutes typed in by hand) is placed as `manualTimeSpent` places it. Without snapshots, or when they rise by more than `timeSpentMinutes`, it is `manualTimeSpent`.
 */
export function gameTimeSpent(
  game: Pick<Videogame, 'timeSpentMinutes' | 'finishedAt'>,
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  yearOf: YearOf = yearOfDate,
): TimeSpent | null {
  if (game.timeSpentMinutes === null) return null;
  const [first, ...rest] = [...playtime].sort((a, b) => a.month.localeCompare(b.month));
  if (first === undefined) return manualTimeSpent(game, yearOf);
  const placed: TimedViewing[] = [];
  let highest = first.minutes;
  let previous = first.month;
  for (const snapshot of rest) {
    if (snapshot.minutes > highest) {
      const year = yearOf(snapshot.month);
      if (year !== null && yearOf(nextMonth(previous)) === year) {
        placed.push({ year, minutes: snapshot.minutes - highest });
      }
      highest = snapshot.minutes;
    }
    previous = snapshot.month;
  }
  const placedMinutes = placed.reduce((sum, viewing) => sum + viewing.minutes, 0);
  if (placedMinutes > game.timeSpentMinutes) return manualTimeSpent(game, yearOf);
  return tallyTimeSpent([
    ...placed,
    { year: yearOf(game.finishedAt), minutes: game.timeSpentMinutes - placedMinutes },
  ]);
}
