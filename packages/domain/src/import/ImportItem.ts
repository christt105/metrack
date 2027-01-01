import type { ImportedMovieItem } from './ImportedMovieItem.js';
import type { ImportedSeriesItem } from './ImportedSeriesItem.js';
import type { ImportedWorkItem } from './ImportedWorkItem.js';

/** One title of a history, already matched with its provider, whichever service it comes from. */
export type ImportItem = ImportedMovieItem | ImportedSeriesItem | ImportedWorkItem;
