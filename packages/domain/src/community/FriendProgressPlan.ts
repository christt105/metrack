import type { NextSeasonPick } from '../next/NextSeasonPick.js';
import type { Season } from '../Season.js';

/** What the season entries alone say of someone's progress in a series, before reading any episode. */
export interface FriendProgressPlan {
  /** The furthest season they are on, or the last one they started when none is in progress. */
  season: Season;
  pick: NextSeasonPick | null;
  /** Every other season is watched and published, or has not aired, so being up to date can be said. */
  complete: boolean;
  /** There is a season after the one they are on. */
  announced: boolean;
}
