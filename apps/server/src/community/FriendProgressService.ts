import {
  episodeKey,
  friendProgress,
  friendProgressSeasons,
  needsEpisodeWatches,
  planFriendProgress,
  type ActivityCollection,
  type SeriesProgress,
  type FriendProgressPlan,
  type TitleFriend,
  type WatchingSeries,
} from '@metrack/domain';
import type { FriendProgressRepository } from '../storage/repositories/FriendProgressRepository.js';
import type { SeriesTracking } from '../storage/repositories/SeriesTracking.js';

const WATCHING_LIMIT = 10;

interface Planned<T extends SeriesTracking> {
  item: T;
  plan: FriendProgressPlan;
}

/**
 * How far other people are in their series. The season entries decide who has a progress to show before anything of
 * the episodes is read, and then one query reads every catalog and another every watched episode needed.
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

  /** The series a person is in the middle of, the last one watched first. */
  async watching(userId: number): Promise<WatchingSeries[]> {
    const today = this.today();
    const planned: Planned<Awaited<ReturnType<FriendProgressRepository['current']>>[number]>[] = [];
    for (const item of await this.repository.current(userId)) {
      if (planned.length === WATCHING_LIMIT) break;
      const plan = planFriendProgress(item.seasons(), today);
      if (plan?.pick && !plan.pick.newSeason) planned.push({ item, plan });
    }
    const progress = await this.progress(planned, today);
    return planned.flatMap(({ item: { seriesId, title, cover } }, index) => {
      const shown = progress[index];
      return shown ? [{ id: seriesId, title, cover, progress: shown }] : [];
    });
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
