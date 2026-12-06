import type { ArchivedLibrary } from './ArchivedLibrary.js';
import { findArchivedMovie } from './findArchivedMovie.js';
import { findArchivedSeries } from './findArchivedSeries.js';
import { findStoredMovie } from './findStoredMovie.js';
import { findStoredSeries } from './findStoredSeries.js';
import type { LibraryMovie } from './LibraryMovie.js';
import type { LibrarySeries } from './LibrarySeries.js';
import { mergeArchivedSeasons } from './mergeArchivedSeasons.js';
import type { SyncState } from './SyncState.js';
import { withAlternateId } from './withAlternateId.js';

/**
 * The library with the archived titles added, so the playback of deleted files is matched like any other. An
 * archived series joins the library series with its Jellyfin id, or else the library series that is the same
 * stored series (see `findArchivedSeries` and `mergeArchivedSeasons`); an archived movie becomes an alternate id of
 * the library movie that is the same stored movie. A title only the stored tracking knows is added with the stored
 * provider ids (a movie only when its runtime is known) and marked as archived: the planner never changes a title
 * only to link it to an archived Jellyfin id, and keeps the Jellyfin id the stored title has. An archived title that matches nothing stored is left out, so its playback stays unmatched, and
 * nothing is ever created or sent to the unlinked inbox from the archive.
 */
export function mergeArchivedLibrary(
  library: { movies: readonly LibraryMovie[]; series: readonly LibrarySeries[] },
  archived: ArchivedLibrary | undefined,
  state: SyncState,
): { movies: LibraryMovie[]; series: LibrarySeries[] } {
  const series = [...library.series];
  const movies = [...library.movies];
  if (!archived) return { movies, series };
  for (const item of archived.series) {
    let at = series.findIndex((s) => s.jellyfinId === item.jellyfinId);
    const stored = at < 0 ? findArchivedSeries(state, item) : undefined;
    if (stored) at = series.findIndex((s) => findStoredSeries(state, s)?.id === stored.id);
    const target = series[at];
    if (target) {
      series[at] = mergeArchivedSeasons(target, item.seasons);
      continue;
    }
    if (!stored) continue;
    const linked = stored.jellyfinId === item.jellyfinId;
    if (!linked && stored.tmdbId === null && stored.tvdbId === null) continue;
    series.push(
      mergeArchivedSeasons(
        {
          ...item,
          archived: true,
          seasons: [],
          tmdbId: linked ? item.tmdbId : stored.tmdbId,
          tvdbId: linked || stored.tmdbId !== null ? item.tvdbId : stored.tvdbId,
        },
        item.seasons,
      ),
    );
  }
  for (const item of archived.movies) {
    if (movies.some((m) => m.jellyfinId === item.jellyfinId)) continue;
    const stored = findArchivedMovie(state, item);
    if (!stored) continue;
    const at = movies.findIndex((m) => findStoredMovie(state, m)?.id === stored.id);
    const target = movies[at];
    if (target) {
      movies[at] = withAlternateId(target, item.jellyfinId);
      continue;
    }
    const linked = stored.jellyfinId === item.jellyfinId;
    if (item.runtimeSeconds === null || (!linked && stored.tmdbId === null)) continue;
    movies.push({ ...item, archived: true, tmdbId: linked ? item.tmdbId : stored.tmdbId });
  }
  return { movies, series };
}
