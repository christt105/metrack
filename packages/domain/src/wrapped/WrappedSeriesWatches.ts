import type { EpisodeWatches } from '../EpisodeWatches.js';

/** The episodes a user watched and skipped of one series. */
export interface WrappedSeriesWatches {
  seriesId: number;
  watched: EpisodeWatches;
  skipped: readonly string[];
}
