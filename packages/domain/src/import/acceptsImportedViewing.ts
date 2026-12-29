import type { Movie } from '../Movie.js';

/** Whether a movie of the library is still only planned, so an imported viewing completes it instead of changing what the user recorded. */
export function acceptsImportedViewing(
  movie: Pick<Movie, 'status' | 'startedAt' | 'finishedAt'>,
): boolean {
  return movie.status === 'planned' && movie.startedAt === null && movie.finishedAt === null;
}
