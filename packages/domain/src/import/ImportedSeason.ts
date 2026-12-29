import type { ImportedEpisode } from './ImportedEpisode.js';

/** The watched episodes of one season, numbered as TMDB numbers it in the ordering the user follows. */
export interface ImportedSeason {
  number: number;
  episodes: ImportedEpisode[];
}
