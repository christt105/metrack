import type { LibraryMovie } from './LibraryMovie.js';
import type { LibrarySeries } from './LibrarySeries.js';

/** The library with every movie and episode whose Jellyfin id is in `ids` marked as played. */
export function withPlayedItems(
  library: { movies: LibraryMovie[]; series: LibrarySeries[] },
  ids: ReadonlySet<string>,
): { movies: LibraryMovie[]; series: LibrarySeries[] } {
  if (ids.size === 0) return library;
  const mark = <T extends { jellyfinId: string; played?: boolean }>(item: T): T =>
    !item.played && ids.has(item.jellyfinId) ? { ...item, played: true } : item;
  return {
    movies: library.movies.map(mark),
    series: library.series.map((series) => ({
      ...series,
      seasons: series.seasons.map((season) => ({
        ...season,
        episodes: season.episodes.map(mark),
      })),
    })),
  };
}
