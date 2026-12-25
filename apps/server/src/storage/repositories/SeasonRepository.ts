import type { Season, SeasonOrderingNotice } from '@metrack/domain';
import type { CompletedSeasonEntry } from './CompletedSeasonEntry.js';
import type { MediaEntityRepository } from './MediaEntityRepository.js';

export interface SeasonRepository extends MediaEntityRepository<Season> {
  /**
   * The seasons of the user in scope, only of the ordering each series has for that user
   * (`series_entry.tmdb_episode_group`), or the regular seasons when the user's ordering has no seasons.
   */
  list(): Promise<Season[]>;
  /** The user's seasons of every ordering, each marked with its `episodeGroup`. */
  listAllOrderings(): Promise<Season[]>;
  /** Series ids with at least one season entry of the user's ordering for the user in scope, ordered by id. */
  listSeriesIds(): Promise<number[]>;
  /** Seasons of one series in the user's ordering, ordered by number. */
  listBySeries(seriesId: number): Promise<Season[]>;
  /**
   * Of `seasonIds`, the user's completed seasons whose complete catalog has an episode dated after `today`, or
   * after the day the catalog was fetched, read in one query. Only the catalogs of those seasons are read.
   */
  listAwaitingIds(seasonIds: readonly number[], today: string): Promise<number[]>;
  /**
   * The user's seasons of one series in the given ordering (`null` for the regular seasons), ordered by number,
   * whichever ordering the user follows. Seasons of that ordering the user has no entry for are not listed.
   */
  listByOrdering(seriesId: number, episodeGroup: string | null): Promise<Season[]>;
  /**
   * The orderings some user follows for the series, whichever user it is, plus the regular seasons, which are
   * always listed first. `null` stands for the regular seasons. Not scoped.
   */
  listOrderingsInUse(seriesId: number): Promise<(string | null)[]>;
  /**
   * Deletes up to `limit` orderings, never the regular seasons, that no user follows and where no user has a
   * season entry of any kind, with their episode catalog and filler. Answers how many orderings it deleted. Not scoped.
   */
  deleteUnusedOrderings(limit: number): Promise<number>;
  /**
   * What the user in scope wrote (ratings, reviews, tags) in the seasons of the orderings of one series other
   * than the one they follow, one row per ordering that holds something.
   */
  listOtherOrderingNotices(seriesId: number): Promise<SeasonOrderingNotice[]>;
  /** The completed entries of every user for the season that have watches of the series. Not scoped. */
  listCompletedEntries(seasonId: number): Promise<CompletedSeasonEntry[]>;
  /** Sets the completed entries of the given users for the season back to in progress, unfinished. Not scoped. */
  reopenEntries(seasonId: number, userIds: readonly number[]): Promise<void>;
}
