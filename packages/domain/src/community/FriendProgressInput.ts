import type { NextEpisodeInput } from '../next/NextEpisodeInput.js';
import type { Viewing } from '../Viewing.js';
import type { FriendProgressPlan } from './FriendProgressPlan.js';

export interface FriendProgressInput {
  plan: FriendProgressPlan;
  /** The complete stored catalogs of the seasons in `friendProgressSeasons(plan)`, by season id. */
  catalogs: ReadonlyMap<number, NonNullable<NextEpisodeInput['catalog']>>;
  /**
   * The viewings of each episode of the catalog of `plan.season`, in its order; null for one not watched and empty for
   * one watched on an unknown date. A season `needsEpisodeWatches` leaves out can have none.
   */
  viewings: readonly (readonly Viewing[] | null)[];
  skipped: readonly string[];
  /** When the next announced episode of the series airs, null when none is known. */
  nextAirDate: string | null;
  today: string;
}
