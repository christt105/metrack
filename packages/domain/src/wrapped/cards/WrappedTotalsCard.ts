import type { WrappedEpisodeCount } from '../WrappedEpisodeCount.js';
import type { WrappedTotals } from '../WrappedTotals.js';

/** The headline counts and the series with the most episodes. */
export interface WrappedTotalsCard {
  kind: 'totals';
  totals: WrappedTotals;
  mostEpisodes: WrappedEpisodeCount | null;
}
