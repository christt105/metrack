import {
  COLLECTIONS,
  MEDIA_TYPE_OF_COLLECTION,
  type ConnectorSyncRequest,
  type ConnectorSyncResponse,
  type ConnectorSyncState,
  type ConnectorUser,
  type EntityRef,
  type MediaType,
  type MovieDateState,
  type RefreshResult,
  type SyncPlan,
  readViewings,
  finishDates,
  toWireSyncState,
} from '@metrack/domain';
import type { AlertUser } from '../alerts/AlertUser.js';
import type { DeliverAlertRequest } from '../alerts/DeliverAlertRequest.js';
import type { DeliverAlertResponse } from '../alerts/DeliverAlertResponse.js';
import type { FollowedTitle } from '../alerts/FollowedTitle.js';
import type { ReconcileSeasonsRequest } from '../alerts/ReconcileSeasonsRequest.js';
import type { ReconcileSeasonsResponse } from '../alerts/ReconcileSeasonsResponse.js';
import { followedSeriesTitles } from '../alerts/followedSeriesTitles.js';
import { reconcileSeasons } from '../alerts/reconcileSeasons.js';
import type { ObserveMovieDatesRequest } from '../alerts/ObserveMovieDatesRequest.js';
import { observeStoredMovieDates } from '../alerts/observeStoredMovieDates.js';
import type { RecordDateAlertsRequest } from '../alerts/RecordDateAlertsRequest.js';
import type { RecordAlertsRequest } from '../alerts/RecordAlertsRequest.js';
import type { RecordAlertsResponse } from '../alerts/RecordAlertsResponse.js';
import type { ReleaseState } from '../alerts/ReleaseState.js';
import { ApiError } from '../api/ApiError.js';
import type { CommunityBackfillBatch } from '../community/CommunityBackfillBatch.js';
import type { CommunityBackfillRequest } from '../community/CommunityBackfillRequest.js';
import type { CommunityPushHandover } from '../community/CommunityPushHandover.js';
import type { CommunityPushRequest } from '../community/CommunityPushRequest.js';
import { toPushDeviceTarget } from '../push/toPushDeviceTarget.js';
import type { OperatorDevice } from '../push/OperatorDevice.js';
import { OWNER_ID } from '../users/OWNER_ID.js';
import { CATCH_UP_LIMITS } from './CATCH_UP_LIMITS.js';
import type { CatchUpBatch } from './CatchUpBatch.js';
import { assertPlanOwned } from './assertPlanOwned.js';
import type { ConnectorServiceDeps } from './ConnectorServiceDeps.js';
import { EntryWriteConflict } from '../storage/EntryWriteConflict.js';
import type { SyncApplyOutcome } from './SyncApplyOutcome.js';
import { loadPlanTitles } from './loadPlanTitles.js';
import { loadSyncState } from './loadSyncState.js';

/**
 * What the home connector does to the accounts with a Jellyfin user set: reading what the sync compares against,
 * applying a plan it computed at home (and telling the user which titles it left pending review), and refreshing the
 * titles that plan created. Every method acts as the user it is given, never as whoever signed in; the routes decide
 * who may name whom.
 */
export class ConnectorService {
  constructor(private readonly deps: ConnectorServiceDeps) {}

  /** The users with a Jellyfin account set, ordered by id. */
  async users(): Promise<ConnectorUser[]> {
    const names = new Map((await this.deps.users.list()).map((user) => [user.id, user.name]));
    return (await this.deps.settings.list()).flatMap(({ userId, settings }) =>
      settings.jellyfinUser
        ? [{ id: userId, name: names.get(userId) ?? '', jellyfinUser: settings.jellyfinUser }]
        : [],
    );
  }

  async user(userId: number): Promise<ConnectorUser | undefined> {
    return (await this.users()).find((user) => user.id === userId);
  }

  state(userId: number): Promise<ConnectorSyncState> {
    return this.deps.scope.run(userId, async () => ({
      contentVersion: await this.deps.versions.current(userId),
      state: toWireSyncState(await loadSyncState(this.deps.targets)),
      unfetched: await this.unfetched(),
    }));
  }

  apply(userId: number, request: ConnectorSyncRequest): Promise<ConnectorSyncResponse> {
    return this.deps.scope.run(userId, async () => {
      if ((await this.deps.versions.current(userId)) !== request.contentVersion) {
        throw ApiError.conflict(
          'content_changed',
          'The library changed since the plan was computed, read it again',
        );
      }
      const plan = withFinishDates(request.plan);
      assertPlanOwned(plan, await loadPlanTitles(plan, this.deps.targets));
      let outcome: SyncApplyOutcome;
      try {
        outcome = await this.deps.applier.apply(plan);
      } catch (error) {
        if (!(error instanceof EntryWriteConflict)) throw error;
        throw ApiError.conflict(
          'content_changed',
          'The library changed since the plan was computed, read it again',
        );
      } finally {
        await this.deps.versions.bump(userId);
      }
      await this.deps.reviewAlerts?.notify(userId, outcome.pending);
      return { result: outcome.result, created: outcome.created };
    });
  }

  /** The users with at least one device that receives push notifications, ordered by id. */
  async alertUsers(): Promise<AlertUser[]> {
    const names = new Map((await this.deps.users.list()).map((user) => [user.id, user.name]));
    return (await this.deps.subscriptions.userIds()).map((id) => ({
      id,
      name: names.get(id) ?? '',
    }));
  }

  /** The owner's push subscriptions with their keys, for the connector to send operator alerts to directly. */
  operatorDevices(): Promise<OperatorDevice[]> {
    return this.deps.scope.run(OWNER_ID, async () =>
      (await this.deps.subscriptions.list()).map(toPushDeviceTarget),
    );
  }

  /** The user's followed titles with a TMDB id, and their recorded alert keys, one read each. */
  releaseState(userId: number): Promise<ReleaseState> {
    return this.deps.scope.run(userId, async () => {
      const { movies, series } = this.deps.targets;
      return {
        series: followed(followedSeriesTitles(await series.listFollowed())),
        movies: followed(await movies.listFollowed()),
        alerts: await this.deps.alerts.allKeys(),
        dateAlerts: await this.deps.dateAlerts.allKeys(),
      };
    });
  }

  /**
   * Links and creates the seasons a series' release data announces, as `reconcileSeasons` does at home. The user's
   * content version moves only when a stored row changed.
   */
  reconcile(userId: number, request: ReconcileSeasonsRequest): Promise<ReconcileSeasonsResponse> {
    return this.deps.scope.run(userId, async () => {
      const stored = await this.deps.targets.series.get(request.seriesId);
      if (!stored) throw ApiError.notFound();
      const { seasons, changed } = await reconcileSeasons(
        request.seriesId,
        request.release,
        request.today,
        { episodeGroup: stored.entryTmdbEpisodeGroup ?? null, updatesNextEpisode: true },
        this.deps.targets,
      );
      if (changed) await this.deps.versions.bump(userId);
      return { seasons };
    });
  }

  /**
   * Applies one look at a movie's premiere dates to its shared catalog entry. The user's content version moves only
   * when the stored state changed.
   */
  observeMovieDates(userId: number, request: ObserveMovieDatesRequest): Promise<MovieDateState> {
    return this.deps.scope.run(userId, async () => {
      const result = await observeStoredMovieDates(
        this.deps.movieDates,
        request.movieId,
        request.observed,
        request.observedAt,
      );
      if (!result) throw ApiError.notFound();
      if (result.changed) await this.deps.versions.bump(userId);
      return result.state;
    });
  }

  /** Sends a notification to every device of the user and says whether any push service accepted it. */
  async deliverAlert(userId: number, request: DeliverAlertRequest): Promise<DeliverAlertResponse> {
    const { title, message, imageUrl, url, tag } = request;
    const delivered = await this.deps.notifierFor(userId).notify(title, message, {
      ...(imageUrl === undefined ? {} : { imageUrl }),
      ...(url === undefined ? {} : { url }),
      ...(tag === undefined ? {} : { tag }),
    });
    return { delivered };
  }

  /** Records alerts the connector delivered. Keys that were recorded before are ignored. */
  recordAlerts(userId: number, request: RecordAlertsRequest): Promise<RecordAlertsResponse> {
    return this.deps.scope.run(userId, async () => {
      let recorded = 0;
      for (const alert of request.alerts) {
        if (await this.deps.alerts.record(alert)) recorded += 1;
      }
      return { recorded };
    });
  }

  /** Records date alerts the connector delivered. Keys that were recorded before are ignored. */
  recordDateAlerts(
    userId: number,
    request: RecordDateAlertsRequest,
  ): Promise<RecordAlertsResponse> {
    return this.deps.scope.run(userId, async () => {
      let recorded = 0;
      for (const alert of request.alerts) {
        if (await this.deps.dateAlerts.record(alert)) recorded += 1;
      }
      return { recorded };
    });
  }

  private async unfetched(): Promise<EntityRef[]> {
    const refs: EntityRef[] = [];
    for (const type of ['movie', 'series'] as const) {
      if (!this.deps.metadata?.supports(type)) continue;
      for (const id of await this.deps.states.unfetched(type)) refs.push({ type, id });
    }
    return refs;
  }

  /** Runs one capped batch of the season catalog backfill. */
  catchUpSeasonCatalogs(): Promise<CatchUpBatch> {
    const job = this.deps.maintenance?.seasonCatalogs;
    if (!job) {
      throw ApiError.notImplemented(
        'no_tmdb',
        'The server has no TMDB key, so it fills in no catalogs',
      );
    }
    return job.runCatchUp(CATCH_UP_LIMITS.seasonCatalogs);
  }

  /** Runs one capped batch of the background season catalog refresh. */
  catchUpCatalogRefresh(): Promise<CatchUpBatch> {
    const job = this.deps.maintenance?.catalogRefresh;
    if (!job) {
      throw ApiError.notImplemented(
        'no_tmdb',
        'The server has no TMDB key, so it refreshes no catalogs',
      );
    }
    return job.runCatchUp(CATCH_UP_LIMITS.catalogRefresh);
  }

  /** Runs one capped step of the daily Steam library refresh. */
  catchUpSteamLibrary(): Promise<CatchUpBatch> {
    const job = this.deps.maintenance?.steamLibrary;
    if (!job) {
      throw ApiError.notImplemented(
        'no_steam',
        'The server has no Steam key, so it refreshes no libraries',
      );
    }
    return job.runCatchUp();
  }

  /** Runs one capped batch of the Steam achievements backlog. */
  catchUpSteamAchievements(): Promise<CatchUpBatch> {
    const job = this.deps.maintenance?.steamAchievements;
    if (!job) {
      throw ApiError.notImplemented(
        'no_steam',
        'The server has no Steam key, so it checks no achievements',
      );
    }
    return job.runCatchUp(CATCH_UP_LIMITS.steamAchievements);
  }

  /** Records what became of the last community notification handed over and claims the next one. */
  communityPush(request: CommunityPushRequest): Promise<CommunityPushHandover> {
    const desk = this.deps.maintenance?.communityPush;
    if (!desk) {
      throw ApiError.notImplemented(
        'push_not_configured',
        'The server has no VAPID keys, so it sends no notifications',
      );
    }
    return desk.handOver(request);
  }

  /** Runs one capped batch of the community activity backfill, or counts what it would create. */
  backfillCommunityActivity(request: CommunityBackfillRequest): Promise<CommunityBackfillBatch> {
    const job = this.deps.maintenance?.communityActivity;
    if (!job) {
      throw ApiError.notImplemented(
        'no_community_backfill',
        'The server cannot backfill community activity',
      );
    }
    return job.runCatchUp(request, CATCH_UP_LIMITS.communityActivity);
  }

  /** Fetches the metadata of one title. The user's content version moves only when a stored field changed. */
  refresh(userId: number, type: MediaType, id: number, pinStored = true): Promise<RefreshResult> {
    const { metadata, editor, versions, scope } = this.deps;
    if (!metadata?.supports(type)) {
      throw ApiError.notImplemented(
        'no_metadata_source',
        `No metadata source is configured for ${type}`,
      );
    }
    return scope.run(userId, async () => {
      const collection = COLLECTIONS.find((c) => MEDIA_TYPE_OF_COLLECTION[c] === type);
      if (editor && collection) await editor.require(collection, id);
      let result: RefreshResult;
      try {
        result = await metadata.refresh(type, id, true, { pinStored });
      } catch {
        throw ApiError.notFound();
      }
      if (result.outcome === 'updated' && result.fields.length > 0) await versions.bump(userId);
      return result;
    });
  }
}

function followed(
  titles: readonly {
    id: number;
    tmdbId: number | null;
    title: string;
    tmdbEpisodeGroup?: string | null;
  }[],
): FollowedTitle[] {
  return titles.flatMap((t) =>
    t.tmdbId === null
      ? []
      : [
          {
            id: t.id,
            tmdbId: t.tmdbId,
            title: t.title,
            ...(t.tmdbEpisodeGroup ? { tmdbEpisodeGroup: t.tmdbEpisodeGroup } : {}),
          },
        ],
  );
}

function withFinishDates(plan: SyncPlan): SyncPlan {
  return {
    ...plan,
    movies: plan.movies.map((m) => ({ ...m, rewatches: finishDates(readViewings(m.rewatches)) })),
  };
}
