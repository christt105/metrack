import type { NextEpisode } from '@metrack/domain';
import type { CatalogRefreshCandidate } from './CatalogRefreshCandidate.js';
import type { RefreshableSeason } from './RefreshableSeason.js';

/** What the background catalog refresh reads and writes; shared data, not scoped to a user. */
export interface CatalogRefreshRepository {
  /**
   * The series with a TMDB id that some user has in their library and whose check was due at or before `dueBy` (an
   * ISO timestamp), or that were never checked: the ones never checked first, then the longest due, at most `limit`.
   */
  listDue(dueBy: string, limit: number): Promise<CatalogRefreshCandidate[]>;
  /** The regular seasons of the series (no episode group), ordered by number, with their catalogs. */
  listSeasons(seriesId: number): Promise<RefreshableSeason[]>;
  /**
   * Records that the series was checked at `checkedAt` and is due again at `dueAt`, and, when `nextEpisode` is
   * given, stores it as the series' next episode checked at `checkedAt`, in one atomic write. The catalog version
   * moves only when the next episode changed.
   */
  markChecked(
    seriesId: number,
    checkedAt: string,
    dueAt: string,
    nextEpisode?: NextEpisode | null,
  ): Promise<void>;
}
