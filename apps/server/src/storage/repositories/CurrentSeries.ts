import type { SeriesTracking } from './SeriesTracking.js';

/** A series someone has a season in progress or an open rewatch of. */
export interface CurrentSeries extends SeriesTracking {
  title: string;
  cover: string | null;
}
