import type { AlertKey } from '@metrack/domain';
import type { NewReleaseAlert } from '../storage/repositories/NewReleaseAlert.js';
import type { AlertSubject } from './AlertSubject.js';
import type { FollowedTitle } from './FollowedTitle.js';
import type { ReconcileOrdering } from './ReconcileOrdering.js';
import type { ReconciledSeason } from './ReconciledSeason.js';
import type { SeriesRelease } from './SeriesRelease.js';

/**
 * Where the release watcher keeps what it reads and writes, for one user: at home the repositories, in the
 * connector calls to the cloud. Every method may reject, which the watcher treats like any failed check.
 */
export interface ReleaseStore {
  followedSeries(): Promise<FollowedTitle[]>;
  followedMovies(): Promise<FollowedTitle[]>;
  /**
   * The orderings of the series to look at, the one the user follows first: the others are the ones some user
   * follows in which this user also has seasons.
   */
  orderings(series: FollowedTitle): Promise<(string | null)[]>;
  /** Links the seasons the source announces to the seasons of one ordering of the series and creates the new ones. */
  reconcileSeasons(
    seriesId: number,
    release: SeriesRelease,
    today: string,
    ordering: ReconcileOrdering,
  ): Promise<ReconciledSeason[]>;
  /** The keys already recorded for these subjects. */
  sentAlerts(subjects: readonly AlertSubject[]): Promise<AlertKey[]>;
  /** Records an alert that was delivered. Recording the same key twice is harmless. */
  recordAlert(alert: NewReleaseAlert): Promise<void>;
}
