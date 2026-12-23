import type { SeasonCatalog } from './SeasonCatalog.js';
import type { SeasonWatches } from './SeasonWatches.js';

/** The answer to a `ViewedSeasonRequest`. */
export interface ViewedSeason
  extends Pick<SeasonCatalog, 'seasonId'>, Pick<SeasonWatches, 'seriesId' | 'skipped'> {
  /** The day of the latest viewing not abandoned, null when none has a date. */
  viewedOn: string | null;
  /** Read on demand, for the few series shown; null without a complete catalog or when not listed. */
  catalog: () => Pick<SeasonCatalog, 'source' | 'episodes'> | null;
  /** The viewings of each episode of the catalog, in its order. */
  viewings: () => SeasonWatches['viewings'];
}
