import type { ImportSeriesLibrary } from './ImportSeriesLibrary.js';

/** A TMDB series before importing watches into it. */
export interface ImportSeriesResponse {
  tmdbId: number;
  /** The season numbers of the ordering the user follows, or of the regular seasons; specials are left out. */
  seasons: number[];
  /** Null when the user does not have the series. */
  library: ImportSeriesLibrary | null;
}
