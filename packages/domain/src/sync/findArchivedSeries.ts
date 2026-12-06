import type { Series } from '../Series.js';
import { findUniqueByTitle } from './findUniqueByTitle.js';
import type { LibrarySeries } from './LibrarySeries.js';
import type { SyncState } from './SyncState.js';
import { yearOf } from './yearOf.js';

/**
 * The stored series an archived library series is: the same Jellyfin id, or else the only stored series with its
 * title and year (see `findUniqueByTitle`), since the history keeps no provider ids.
 */
export function findArchivedSeries(state: SyncState, item: LibrarySeries): Series | undefined {
  return (
    state.series.find((s) => s.jellyfinId === item.jellyfinId) ??
    findUniqueByTitle(state.series, item.title, item.year, (s) => ({
      titles: [s.title, s.originalTitle],
      year: yearOf(s.firstAirDate),
    }))
  );
}
