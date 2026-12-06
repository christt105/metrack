import type { WrappedMovies } from '../WrappedMovies.js';

/** The movies of the period: how many viewings, first, last, longest, director and rewatched. */
export interface WrappedMoviesCard {
  kind: 'movies';
  count: number;
  movies: WrappedMovies;
}
