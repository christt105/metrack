import type { Movie } from '../Movie.js';

/** What the user already has of a movie, as an import sees it. */
export type ImportMovieLibrary = Pick<Movie, 'status' | 'startedAt' | 'finishedAt' | 'rating'>;
