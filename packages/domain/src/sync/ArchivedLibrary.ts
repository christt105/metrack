import type { LibraryMovie } from './LibraryMovie.js';
import type { LibrarySeries } from './LibrarySeries.js';

/**
 * The movies and episodes the playback history remembers after they left the media server library (deleted files),
 * with their series and seasons as the library numbered them. They carry no provider ids.
 */
export interface ArchivedLibrary {
  movies: readonly LibraryMovie[];
  series: readonly LibrarySeries[];
}
