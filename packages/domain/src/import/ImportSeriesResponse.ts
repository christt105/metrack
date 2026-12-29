import type { ImportSeriesLibrary } from './ImportSeriesLibrary.js';

/** A TMDB series before importing watches into it. */
export interface ImportSeriesResponse {
  tmdbId: number;
  /** The title in the server's language. */
  title: string | null;
  year: number | null;
  /** The season numbers of the ordering the user follows, or of the regular seasons; specials are left out. */
  seasons: number[];
  /** Whether the user follows an episode group, whose numbers are not those of the regular seasons. */
  grouped: boolean;
  /** Null when the user does not have the series. */
  library: ImportSeriesLibrary | null;
}
