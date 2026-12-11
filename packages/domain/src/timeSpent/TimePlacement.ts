import type { TimeSpent } from './TimeSpent.js';

/**
 * How the time of a game or book splits (see `placeTimeSpent`). `steam` says whether the game has Steam playtime snapshots. `entryLimitMinutes` is the most its time entries may add up to: the part of Steam's total the snapshot rises do not explain, or `MAX_TIME_SPENT_MINUTES` without snapshots. `unplacedMinutes` is the part of the total that neither the rises nor the entries place, which goes to the year the item finished.
 */
export interface TimePlacement {
  timeSpent: TimeSpent | null;
  steam: boolean;
  entryLimitMinutes: number;
  unplacedMinutes: number;
}
