import type { SeriesProgressState } from './SeriesProgressState.js';

/** How far someone is in a series, in the episode order they follow. */
export interface SeriesProgress {
  state: SeriesProgressState;
  season: number;
  /** The last episode watched before the next one; null when the season was started without any. */
  episode: number | null;
  /** The season is being watched again. */
  rewatch: boolean;
}
