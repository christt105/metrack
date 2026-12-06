import type { WrappedCount } from './WrappedCount.js';
import type { WrappedDatedItem } from './WrappedDatedItem.js';
import type { WrappedRuntimeItem } from './WrappedRuntimeItem.js';

/** The movie card: the first and last viewing of the period, the longest movie, the director with the most movies (at least two) and the movies rewatched in it. */
export interface WrappedMovies {
  first: WrappedDatedItem | null;
  last: WrappedDatedItem | null;
  longest: WrappedRuntimeItem | null;
  director: WrappedCount | null;
  rewatched: WrappedDatedItem[];
}
