import type { WrappedBinge } from './WrappedBinge.js';
import type { WrappedEpisodeCount } from './WrappedEpisodeCount.js';
import type { WrappedKeptUp } from './WrappedKeptUp.js';

/** The series cards: the season of the year, the airing one followed most closely, and the series with the most episodes, most first. */
export interface WrappedSeriesCards {
  binge: WrappedBinge | null;
  keptUp: WrappedKeptUp | null;
  mostEpisodes: WrappedEpisodeCount[];
}
