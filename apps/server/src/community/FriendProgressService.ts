import {
  episodeKey,
  friendProgress,
  friendProgressSeasons,
  isPublished,
  needsEpisodeWatches,
  planFriendProgress,
  type ActivityCollection,
  type SeriesProgress,
  type FriendProgressPlan,
  type Season,
  type TitleFriend,
  type WatchingSeries,
} from '@metrack/domain';
import type { FriendProgressRepository } from '../storage/repositories/FriendProgressRepository.js';
import type { CurrentSeries } from '../storage/repositories/CurrentSeries.js';
import type { SeriesTracking } from '../storage/repositories/SeriesTracking.js';
import type { ViewedSeason } from '../storage/repositories/ViewedSeason.js';
import type { ViewedSeasonRequest } from '../storage/repositories/ViewedSeasonRequest.js';

const WATCHING_LIMIT = 10;

interface Planned<T extends SeriesTracking> {
  item: T;
  plan: FriendProgressPlan;
}

const isBeingWatched = (season: Season): boolean =>
  isPublished(season) &&
  (season.status === 'in_progress' ||
    season.rewatches.some(({ finishedAt }) => finishedAt === null));

const latest = (days: (string | null)[]): string =>
  days.reduce<string>((last, day) => (day !== null && day > last ? day : last), '');

const descending = (a: string, b: string): number => Number(a < b) - Number(a > b);

/** The seasons to look at for the latest viewing: the one that tells the progress, listed, and the others in progress. */
function viewedRequests(
  { userId, seriesId }: SeriesTracking,
  { season, pick }: FriendProgressPlan,
  seasons: readonly Season[],
): ViewedSeasonRequest[] {
  const wholeSeries = seasons.every(isPublished);
  return seasons
    .filter((other) => other.id === season.id || isBeingWatched(other))
    .map(({ id, number }) => ({
      userId,
      seriesId,
      seasonId: id,
      seasonNumber: number,
      listed: id === season.id,
      dated: id === season.id && pick?.rewatch === true,
      wholeSeries,
    }));
}

/**
 * How far other people are in their series. The season entries decide who has a progress to show before anything of
 * the episodes is read, and then the catalogs and watched episodes needed are read together, never one by one.
 */
export class FriendProgressService {
  constructor(
    private readonly repository: FriendProgressRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The people the viewer follows who have a title, leaving out who has no progress to show in a series. */
  async friends(
    viewer: number,
    collection: ActivityCollection,
    itemId: number,
  ): Promise<TitleFriend[]> {
    if (collection !== 'series' && collection !== 'season') {
      return this.repository.entries(viewer, collection, itemId);
    }
    const today = this.today();
    const planned = (await this.repository.series(viewer, collection, itemId)).flatMap((item) => {
      const plan = planFriendProgress(item.seasons(), today);
      return plan ? [{ item, plan }] : [];
    });
    const progress = await this.progress(planned, today);
    return planned.map(({ item }, index) => ({
      person: item.person,
      progress: progress[index] ?? null,
      status: null,
      rating: null,
    }));
  }

  /**
   * The series a person is in the middle of, the one with the latest viewing first and then the ones without a date.
   * A completed season counts with its finish. Ties and series without a date go by their last change, unless they
   * have a season pending review, which that change could be about.
   */
  async watching(userId: number): Promise<WatchingSeries[]> {
    const today = this.today();
    const planned = (await this.repository.current(userId)).flatMap((item) => {
      const seasons = item.seasons();
      const plan = planFriendProgress(seasons, today);
      return plan?.pick && !plan.pick.newSeason ? [{ item, plan, seasons }] : [];
    });
    if (planned.length === 0) return [];
    const requests = planned.flatMap(({ item, plan, seasons }) =>
      viewedRequests(item, plan, seasons),
    );
    const viewed = await this.repository.viewed(requests);
    return planned
      .map(({ item, plan, seasons }) => {
        const own = viewed.filter(({ seriesId }) => seriesId === item.seriesId);
        const finishes = seasons
          .filter((season) => isPublished(season) && season.status === 'completed')
          .map(({ finishedAt }) => finishedAt);
        return {
          item,
          plan,
          own,
          viewedOn: latest([...own.map((season) => season.viewedOn), ...finishes]),
          changedAt: seasons.every(isPublished) ? (item.lastActivityAt ?? '') : '',
        };
      })
      .sort(
        (a, b) =>
          descending(a.viewedOn, b.viewedOn) ||
          descending(a.changedAt, b.changedAt) ||
          b.item.seriesId - a.item.seriesId,
      )
      .slice(0, WATCHING_LIMIT)
      .map(({ item, plan, own }) => this.watchingSeries(item, plan, own, today));
  }

  private watchingSeries(
    { seriesId, title, cover, nextAirDate }: CurrentSeries,
    plan: FriendProgressPlan,
    viewed: readonly ViewedSeason[],
    today: string,
  ): WatchingSeries {
    const season = viewed.find(({ seasonId }) => seasonId === plan.season.id);
    const catalog = season?.catalog();
    const progress = friendProgress({
      plan,
      catalogs: new Map(catalog ? [[plan.season.id, catalog]] : []),
      viewings: season?.viewings() ?? [],
      skipped: season?.skipped ?? [],
      nextAirDate,
      today,
    });
    return { id: seriesId, title, cover, progress };
  }

  private async progress(
    planned: readonly Planned<SeriesTracking>[],
    today: string,
  ): Promise<SeriesProgress[]> {
    if (planned.length === 0) return [];
    const seasonIds = [...new Set(planned.flatMap(({ plan }) => friendProgressSeasons(plan)))];
    const catalogs = new Map(
      (await this.repository.catalogs(seasonIds)).map((catalog) => [catalog.seasonId, catalog]),
    );
    const requested = planned.filter(({ plan }) => needsEpisodeWatches(plan));
    const keys: Record<number, string[]> = {};
    for (const { season } of requested.map(({ plan }) => plan)) {
      keys[season.id] ??= (catalogs.get(season.id)?.episodes ?? []).map((episode) =>
        episodeKey(episode, season.number),
      );
    }
    const requests = requested
      .filter(({ plan }) => keys[plan.season.id]?.length)
      .map(({ item, plan }) => ({
        userId: item.userId,
        seriesId: item.seriesId,
        seasonId: plan.season.id,
        dated: plan.pick?.rewatch === true,
      }));
    const watched = new Map(
      (requests.length === 0 ? [] : await this.repository.watches(requests, keys)).map((entry) => [
        `${entry.userId}:${entry.seriesId}`,
        entry,
      ]),
    );
    return planned.map(({ item, plan }) => {
      const entry = watched.get(`${item.userId}:${item.seriesId}`);
      return friendProgress({
        plan,
        catalogs,
        viewings: entry?.viewings ?? [],
        skipped: entry?.skipped ?? [],
        nextAirDate: item.nextAirDate,
        today,
      });
    });
  }

  /** The day the next-episode list goes by, so both give the same next episode. */
  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }
}
