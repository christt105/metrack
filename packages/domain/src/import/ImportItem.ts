import type { ImportedMovieItem } from './ImportedMovieItem.js';
import type { ImportedSeriesItem } from './ImportedSeriesItem.js';

/** One title of a history, already matched with TMDB, whichever service it comes from. */
export type ImportItem = ImportedMovieItem | ImportedSeriesItem;
