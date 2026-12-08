import type { Collection } from '@metrack/domain';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';

/** The collection, in web and API addresses, of each kind of title that can be pending review. */
export const REVIEW_COLLECTIONS: Record<ReviewSubject['type'], Collection> = {
  movie: 'movies',
  season: 'seasons',
  videogame: 'games',
  book: 'books',
};
