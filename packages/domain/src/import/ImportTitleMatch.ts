import type { ImportMovieLibrary } from './ImportMovieLibrary.js';

/** What one reference is on TMDB. */
export interface ImportTitleMatch {
  /** The reference asked for, see `importRefKey`, or the title searched for. */
  ref: string;
  /** `unavailable` when a service did not answer, `busy` when it asked to slow down and the reference is worth sending again. */
  result: 'found' | 'not_found' | 'unavailable' | 'busy';
  tmdbId: number | null;
  /** The title on TMDB, in the server's language. */
  title: string | null;
  year: number | null;
  /** The TVmaze id of a series, whose episode list tells which episodes its numbering names. */
  tvmazeId: number | null;
  /** For a movie, whether the library already tracks it, so an import would leave it as it is. */
  tracked: boolean;
  /** What the library has of a movie; left out when it does not have it. */
  library?: ImportMovieLibrary;
}
