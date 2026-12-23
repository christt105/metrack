import type { MediaType } from '../MediaType.js';
import type { Collection } from './collections.js';

/** The API collection that holds entities of each media type. */
export const COLLECTION_OF_MEDIA_TYPE: Readonly<Record<MediaType, Collection>> = {
  movie: 'movies',
  series: 'series',
  season: 'seasons',
  videogame: 'games',
  book: 'books',
};
