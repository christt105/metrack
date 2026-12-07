import type { AlertKey, DateAlertKey, MovieDateObservation, MovieDateState } from '@metrack/domain';
import type { NewReleaseDateAlert } from '../storage/repositories/NewReleaseDateAlert.js';
import { observeStoredMovieDates } from './observeStoredMovieDates.js';
import type { NewReleaseAlert } from '../storage/repositories/NewReleaseAlert.js';
import type { AlertSubject } from './AlertSubject.js';
import type { FollowedTitle } from './FollowedTitle.js';
import { followedSeriesTitles } from './followedSeriesTitles.js';
import type { HomeReleaseStoreDeps } from './HomeReleaseStoreDeps.js';
import type { ReconcileOrdering } from './ReconcileOrdering.js';
import type { ReconciledSeason } from './ReconciledSeason.js';
import { reconcileSeasons } from './reconcileSeasons.js';
import type { ReleaseStore } from './ReleaseStore.js';
import type { SeriesRelease } from './SeriesRelease.js';

/** The release store over the repositories of whoever the surrounding scope is bound to. */
export class HomeReleaseStore implements ReleaseStore {
  constructor(private readonly deps: HomeReleaseStoreDeps) {}

  async followedSeries(): Promise<FollowedTitle[]> {
    return followedSeriesTitles(await this.deps.series.listFollowed());
  }

  async orderings(series: FollowedTitle): Promise<(string | null)[]> {
    const own = series.tmdbEpisodeGroup ?? null;
    const others: (string | null)[] = [];
    for (const ordering of await this.deps.seasons.listOrderingsInUse(series.id)) {
      if (ordering === own) continue;
      if ((await this.deps.seasons.listByOrdering(series.id, ordering)).length > 0) {
        others.push(ordering);
      }
    }
    return [own, ...others];
  }

  followedMovies(): Promise<FollowedTitle[]> {
    return this.deps.movies.listFollowed();
  }

  async reconcileSeasons(
    seriesId: number,
    release: SeriesRelease,
    today: string,
    ordering: ReconcileOrdering,
  ): Promise<ReconciledSeason[]> {
    return (await reconcileSeasons(seriesId, release, today, ordering, this.deps, this.deps.now))
      .seasons;
  }

  async sentAlerts(subjects: readonly AlertSubject[]): Promise<AlertKey[]> {
    const keys: AlertKey[] = [];
    for (const s of subjects) {
      keys.push(...(await this.deps.alerts.keysFor(s.subjectType, s.subjectId)));
    }
    return keys;
  }

  async recordAlert(alert: NewReleaseAlert): Promise<void> {
    await this.deps.alerts.record(alert);
  }

  async observeMovieDates(
    movieId: number,
    observed: MovieDateObservation,
    at: string,
  ): Promise<MovieDateState> {
    const result = await observeStoredMovieDates(this.deps.movieDates, movieId, observed, at);
    if (!result) throw new Error(`movie ${movieId} not found`);
    return result.state;
  }

  async sentDateAlerts(movieId: number): Promise<DateAlertKey[]> {
    return (await this.deps.dateAlerts.allKeys()).filter(
      (key) => key.subjectType === 'movie' && key.subjectId === movieId,
    );
  }

  async recordDateAlert(alert: NewReleaseDateAlert): Promise<void> {
    await this.deps.dateAlerts.record(alert);
  }
}
