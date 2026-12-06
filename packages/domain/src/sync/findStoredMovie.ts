import type { Movie } from '../Movie.js';
import type { LibraryMovie } from './LibraryMovie.js';
import type { SyncState } from './SyncState.js';

/** The stored movie a library movie is: the same Jellyfin id, or else the same TMDB id. */
export function findStoredMovie(state: SyncState, item: LibraryMovie): Movie | undefined {
  return (
    state.movies.find((m) => m.jellyfinId === item.jellyfinId) ??
    (item.tmdbId === null ? undefined : state.movies.find((m) => m.tmdbId === item.tmdbId))
  );
}
