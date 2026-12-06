import type { SeasonEpisodes } from '@metrack/domain';
import type { CatalogCandidate } from './CatalogCandidate.js';
import type { RekeyedWatches } from './RekeyedWatches.js';

/** What the background catalog backfill reads and writes; shared data, not scoped to a user. */
export interface SeasonCatalogBackfillRepository {
  /**
   * The seasons with a TMDB series that some user has an entry for and whose catalog is missing, incomplete or
   * being refilled, skipping those attempted since `attemptedSince` (an ISO timestamp). Seasons a user finished
   * or watched episodes of come first, the most recently finished first, then the other tracked seasons.
   */
  listCandidates(limit: number, attemptedSince: string): Promise<CatalogCandidate[]>;
  /**
   * The users with watches of the series whose effective ordering is `episodeGroup` (null for the regular
   * seasons): the one they follow, or the regular seasons when theirs has no season rows. Only their
   * `s<season>e<episode>` keys belong to the seasons of that ordering.
   */
  listOrderingUsers(seriesId: number, episodeGroup: string | null): Promise<number[]>;
  /** Records that TMDB could not answer for the season at `at`. */
  markAttempted(seasonId: number, at: string): Promise<void>;
  /**
   * Stores the catalog, the users' watches of the season that moved to its ids and, when given, the season's
   * episode count, in one atomic step.
   */
  store(
    catalog: SeasonEpisodes,
    rekeyed: readonly RekeyedWatches[],
    episodeCount?: number,
  ): Promise<void>;
}
