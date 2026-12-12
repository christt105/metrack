import type { MediaType } from './MediaType.js';
import type { ViewingMedium } from './ViewingMedium.js';

const MEDIUM_OF_TYPE: Record<MediaType, ViewingMedium> = {
  movie: 'video',
  series: 'video',
  season: 'video',
  videogame: 'games',
  book: 'books',
};

/** Whether a title is watched, played or read, which decides the words used for its viewings. */
export function viewingMediumOf(type: MediaType): ViewingMedium {
  return MEDIUM_OF_TYPE[type];
}
