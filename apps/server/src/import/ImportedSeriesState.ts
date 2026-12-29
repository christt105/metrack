import type { Season, Series } from '@metrack/domain';

/** The library rows an imported series is written into. */
export interface ImportedSeriesState {
  series: Series;
  /** The season rows of the ordering the user follows. */
  seasons: Season[];
  /** False when the request ran out of budget before every season TMDB lists was created. */
  complete: boolean;
}
