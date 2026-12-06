import type { WrappedGenre } from '../WrappedGenre.js';

/** The most common genres of the period. */
export interface WrappedGenresCard {
  kind: 'genres';
  genres: WrappedGenre[];
}
