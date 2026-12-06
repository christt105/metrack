import type { Movie } from '../Movie.js';
import { findUniqueByTitle } from './findUniqueByTitle.js';
import type { LibraryMovie } from './LibraryMovie.js';
import type { SyncState } from './SyncState.js';
import { yearOf } from './yearOf.js';

/**
 * The stored movie an archived library movie is: the same Jellyfin id, or else the only stored movie with its title
 * and year (see `findUniqueByTitle`), since the history keeps no provider ids.
 */
export function findArchivedMovie(state: SyncState, item: LibraryMovie): Movie | undefined {
  return (
    state.movies.find((m) => m.jellyfinId === item.jellyfinId) ??
    findUniqueByTitle(state.movies, item.title, item.year, (m) => ({
      titles: [m.title, m.originalTitle],
      year: yearOf(m.releaseDate),
    }))
  );
}
