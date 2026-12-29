import type { ImportedTracking } from './ImportedTracking.js';

/** A movie to import: watched, unless `tracking` says otherwise. */
export interface ImportedMovieItem {
  kind: 'movie';
  /** Names the item in the answer; the client chooses it. */
  key: string;
  tmdbId: number;
  /** ISO `YYYY-MM-DD`, or null when it was watched on an unknown date. Not used when there is `tracking`. */
  watchedOn: string | null;
  /** Left out when the history only has the viewing. */
  tracking?: ImportedTracking;
}
