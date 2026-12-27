import type { TimeEntry } from '../timeSpent/TimeEntry.js';
import { placeTimeSpent } from '../timeSpent/placeTimeSpent.js';
import type { TimeSpent } from '../timeSpent/TimeSpent.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from './WrappedPlaytime.js';

/**
 * The minutes of a game placed by year, as `placeTimeSpent` places them: a rise of its Steam playtime snapshots belongs to the year of the month its snapshot was taken, and only when the months it spans (the one after the previous snapshot to its own) fall in that year, so a rise from a November snapshot to a January one of the next year is never placed; a first snapshot is never placed; each time entry belongs to the year of its day. The rest of the game's total (what Steam counted before the first snapshot and the entries do not place) has no date, so it counts in `minutes` but in no year, never in the year the game finished.
 */
export function wrappedGameTime(
  game: Pick<Videogame, 'timeSpentMinutes'>,
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  entries: readonly Pick<TimeEntry, 'date' | 'minutes'>[],
): TimeSpent | null {
  return placeTimeSpent(
    { timeSpentMinutes: game.timeSpentMinutes, finishedAt: null },
    playtime,
    entries,
  ).timeSpent;
}
