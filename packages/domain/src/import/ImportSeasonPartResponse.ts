import type { ImportEpisode } from './ImportEpisode.js';

/** Some episodes of a regular TMDB season that is too large to read at once. */
export interface ImportSeasonPartResponse {
  episodes: ImportEpisode[];
  /** The episode number to go on from, or null when these are the last ones. */
  next: number | null;
}
