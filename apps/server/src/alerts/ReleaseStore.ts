import type { AlertKey, DateAlertKey, MovieDateObservation, MovieDateState } from '@metrack/domain';
import type { NewReleaseDateAlert } from '../storage/repositories/NewReleaseDateAlert.js';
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
  /** Applies one look at a movie to what was confirmed about its dates and returns the new state. */
  observeMovieDates(
    movieId: number,
    observed: MovieDateObservation,
    at: string,
  ): Promise<MovieDateState>;
  /** The date alert keys already recorded for this movie. */
  sentDateAlerts(movieId: number): Promise<DateAlertKey[]>;
  /** Records a date alert that was delivered. Recording the same key twice is harmless. */
  recordDateAlert(alert: NewReleaseDateAlert): Promise<void>;
}
