import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from '../wrapped/WrappedPlaytime.js';
import { itemTimeSpent } from './itemTimeSpent.js';
import type { TimeSpent } from './TimeSpent.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

/**
 * The minutes of a game, placed by year with its monthly Steam playtime snapshots. Each rise of a snapshot over the highest one before it was played after the previous snapshot's month and by the end of its own, so it goes to that year when those months fall in one year by `yearOf` (the calendar year by default); a drop is never placed. The rest of `timeSpentMinutes` (what was played before the first snapshot, rises whose months span two years and minutes typed in by hand) is placed as `manualTimeSpent` places it. Without snapshots, or when they rise by more than `timeSpentMinutes`, it is `manualTimeSpent`.
 */
export function gameTimeSpent(
  game: Pick<Videogame, 'timeSpentMinutes' | 'finishedAt'>,
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  yearOf: YearOf = yearOfDate,
): TimeSpent | null {
  return itemTimeSpent(game, playtime, [], yearOf);
}
