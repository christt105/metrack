import type { ImportedEpisode } from './ImportedEpisode.js';
import type { ImportedTracking } from './ImportedTracking.js';

/** The watched episodes of one season, numbered as TMDB numbers it in the ordering the user follows. */
export interface ImportedSeason {
  number: number;
  episodes: ImportedEpisode[];
  /** Left out when the history only has viewings. */
  tracking?: ImportedTracking;
}
