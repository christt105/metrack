import type { SeasonCatalog } from './SeasonCatalog.js';
import type { SeasonWatches } from './SeasonWatches.js';

/** The answer to a `ViewedSeasonRequest`; without a complete catalog, or when not listed, it has no episodes. */
export interface ViewedSeason
  extends
    Pick<SeasonCatalog, 'seasonId' | 'source' | 'episodes'>,
    Pick<SeasonWatches, 'seriesId' | 'viewings' | 'skipped'> {
  /** The day of the latest viewing not abandoned, null when none has a date. */
  viewedOn: string | null;
}
