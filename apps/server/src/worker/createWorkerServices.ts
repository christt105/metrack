import { ConnectorSilenceWatch } from '../alerts/ConnectorSilenceWatch.js';
import { CommunityNewsClaimer } from '../community/CommunityNewsClaimer.js';
import { CommunityPushDesk } from '../community/CommunityPushDesk.js';
import { CommunityPushJob } from '../community/CommunityPushJob.js';
import { createCommunityActivityBackfill } from '../community/createCommunityActivityBackfill.js';
import { AccountDeletionService } from '../account/AccountDeletionService.js';
import { createEditServices } from '../api/createEditServices.js';
import { IgdbAvatarProvider } from '../avatars/IgdbAvatarProvider.js';
import { SteamGridDbAvatarProvider } from '../avatars/SteamGridDbAvatarProvider.js';
import { IgdbImageProvider } from '../artwork/IgdbImageProvider.js';
import { SteamGridDbImageProvider } from '../artwork/SteamGridDbImageProvider.js';
import { loadConfig } from '../config/loadConfig.js';
import type { FetchFn } from '../http/FetchFn.js';
import { ImageStore } from '../images/ImageStore.js';
import { R2ImageBlobStore } from '../images/R2ImageBlobStore.js';
import { WebpValidatingEncoder } from '../images/WebpValidatingEncoder.js';
import { PushNotifier } from '../push/PushNotifier.js';
import { WebPushSender } from '../push/WebPushSender.js';
import { FakeMovieProvider } from '../providers/FakeMovieProvider.js';
import { createProviderRegistry } from '../providers/createProviderRegistry.js';
import { IgdbClient } from '../providers/igdb/IgdbClient.js';
import { SteamGridDbClient } from '../providers/steamgriddb/SteamGridDbClient.js';
import { D1ContentVersions } from '../storage/d1/D1ContentVersions.js';
import { D1ConnectorSilenceRepository } from '../storage/d1/D1ConnectorSilenceRepository.js';
import { createD1Repositories } from '../storage/d1/createD1Repositories.js';
import { createImportServices } from '../import/createImportServices.js';
import { createSteamServices } from '../steam/createSteamServices.js';
import { IgdbGameProvider } from '../titles/IgdbGameProvider.js';
import { OWNER_ID } from '../users/OWNER_ID.js';
import { AsyncUserScope } from '../users/AsyncUserScope.js';
import { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import { SeasonCatalogBackfill } from '../seasons/SeasonCatalogBackfill.js';
import { createSeasonCatalogRefresh } from '../seasons/createSeasonCatalogRefresh.js';
import { CatalogWatchRekeyer } from '../seasons/CatalogWatchRekeyer.js';
import { SeasonCatalogFetcher } from '../seasons/SeasonCatalogFetcher.js';
import { TitleDetailsBackfill } from '../backfill/TitleDetailsBackfill.js';
import { SeasonCacheJob } from '../seasons/SeasonCacheJob.js';
import { UnusedOrderingsCleanup } from '../seasons/UnusedOrderingsCleanup.js';
import { ScheduledTick } from './ScheduledTick.js';
import { PendingReviewNotifier } from '../review-alerts/PendingReviewNotifier.js';
import { ReviewReminderJob } from '../review-alerts/ReviewReminderJob.js';
import { ReviewReminders } from '../review-alerts/ReviewReminders.js';
import { stringsOf } from './stringsOf.js';
import type { WorkerEnv } from './WorkerEnv.js';
import type { WorkerServices } from './WorkerServices.js';
import { WorkerUrlGuard } from './WorkerUrlGuard.js';
import { workerFetch } from './workerFetch.js';

/**
 * Builds what both the `fetch` and the `scheduled` handler of the Worker need, over D1 and R2, once per isolate.
 * Images are always recoded by the browser (`IMAGE_ENCODED_BY=client`). The scheduled tick erases deleted
 * accounts, which have no data directory to clean here, and leaves their images for the connector's orphan cleanup.
 */
export function createWorkerServices(
  env: WorkerEnv,
  now: () => Date = () => new Date(),
): WorkerServices {
  const config = loadConfig({ ...stringsOf(env), IMAGE_ENCODED_BY: 'client' });
  const logger = { info: console.log, error: console.error };
  const fakeProviders = env.METRACK_FAKE_PROVIDERS === 'true';
  const fetchForWorker: FetchFn = fakeProviders
    ? (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const message = `Worker test mode blocked an outgoing request to ${url.origin}`;
        logger.error(message);
        return Promise.reject(new Error(message));
      }
    : workerFetch;
  const scope = new AsyncUserScope();
  const repositories = createD1Repositories(env.DB, scope);
  const { movies, series, seasons, videogames, books, unlinked } = repositories;

  const imageStore = new ImageStore(
    repositories.images,
    new R2ImageBlobStore(env.IMAGES),
    fetchForWorker,
    () => new Date(),
    {
      encoder: new WebpValidatingEncoder({
        maxDimension: config.images.maxDimension,
        maxBytes: config.images.maxUploadBytes,
      }),
      urlGuard: new WorkerUrlGuard(),
      quotaBytes: config.images.quotaBytes,
      maxDimension: config.images.maxDimension,
      maxUploadBytes: config.images.maxUploadBytes,
      encodedBy: 'client',
    },
  );
  const steamGridDb = config.steamGridDbToken
    ? new SteamGridDbClient(fetchForWorker, config.steamGridDbToken)
    : null;
  const igdbClient = config.igdb && new IgdbClient(fetchForWorker, config.igdb);
  const igdbGames =
    igdbClient &&
    new IgdbGameProvider(igdbClient, videogames, imageStore, steamGridDb, repositories.gameArtwork);
  const { metadataCache, titleProviders, imageProviders, avatarProviders, tmdb, linkResolver } =
    createProviderRegistry(
      config,
      fetchForWorker,
      repositories,
      imageStore,
      {
        title: igdbGames,
        images: [
          ...(steamGridDb ? [new SteamGridDbImageProvider(steamGridDb)] : []),
          ...(igdbClient ? [new IgdbImageProvider(igdbClient)] : []),
        ],
        igdb: igdbClient ?? undefined,
        avatars: [
          ...(igdbClient ? [new IgdbAvatarProvider(igdbClient)] : []),
          ...(steamGridDb
            ? [new SteamGridDbAvatarProvider(steamGridDb, videogames, igdbClient ?? null)]
            : []),
        ],
      },
      fakeProviders ? new FakeMovieProvider(movies) : undefined,
    );
  const gameArtwork =
    igdbClient &&
    new GameArtworkBackfill(repositories.gameArtwork, imageStore, igdbClient, steamGridDb, logger);
  const steam = createSteamServices(
    config.steamApiKey,
    fetchForWorker,
    videogames,
    repositories.settings,
    repositories.steamLibrary,
    scope,
    new D1ContentVersions(env.DB),
    logger,
    igdbClient &&
      igdbGames &&
      gameArtwork && { client: igdbClient, adder: igdbGames, artwork: gameArtwork },
  );

  const edit = createEditServices({
    sources: {
      movies,
      series,
      seasons,
      videogames,
      books,
      episodeWatches: repositories.episodeWatches,
      timeEntries: repositories.timeEntries,
    },
    unlinked,
    states: repositories.metadataStates,
    images: imageStore,
    cache: metadataCache,
    ...(tmdb ? { tmdb } : {}),
    seasonEpisodes: repositories.seasonEpisodes,
    seasonCatalogStore: repositories.seasonCatalogBackfill,
    seasonFiller: repositories.seasonFiller,
    episodeWatches: repositories.episodeWatches,
    settings: repositories.settings,
    scope,
    steamLibrary: repositories.steamLibrary,
    linkResolver,
    titleProviders,
    imageProviders,
    avatarProviders,
    fetchFn: fetchForWorker,
    now,
  });

  const accountDeletion = new AccountDeletionService(
    repositories.accounts,
    repositories.users,
    null,
    null,
    logger,
    now,
  );
  const pushSender = config.vapid && new WebPushSender(config.vapid, logger, fetchForWorker, now);
  const pushNotifierFor = (userId: number): PushNotifier =>
    new PushNotifier(
      userId,
      repositories.pushSubscriptions,
      scope,
      pushSender,
      logger,
      undefined,
      now,
    );
  const reviewAlerts = new PendingReviewNotifier({
    settings: repositories.settings,
    titles: { movies, series, seasons, videogames, books },
    scope,
    notifierFor: pushNotifierFor,
    logger,
  });
  const communityNews = new CommunityNewsClaimer(repositories.communityPush);
  const communityPush = pushSender && new CommunityPushJob(communityNews, pushNotifierFor);
  const communityPushDesk =
    pushSender &&
    new CommunityPushDesk(
      communityNews,
      repositories.pushSubscriptions,
      scope,
      pushSender.publicKey,
      now,
    );
  const seasonCatalogs = tmdb
    ? new SeasonCatalogBackfill(
        repositories.seasonCatalogBackfill,
        repositories.seasonEpisodes,
        new CatalogWatchRekeyer(repositories.seasonCatalogBackfill, repositories.episodeWatches),
        new SeasonCatalogFetcher(tmdb, () => new Date()),
        logger,
      )
    : undefined;
  const catalogRefresh = tmdb
    ? createSeasonCatalogRefresh(tmdb, repositories, scope, logger, now)
    : undefined;
  return {
    config,
    logger,
    maintenance: {
      ...(seasonCatalogs ? { seasonCatalogs } : {}),
      ...(catalogRefresh ? { catalogRefresh } : {}),
      ...(steam.refresh ? { steamLibrary: steam.refresh } : {}),
      ...(steam.backlog ? { steamAchievements: steam.backlog } : {}),
      ...(communityPushDesk ? { communityPush: communityPushDesk } : {}),
      communityActivity: createCommunityActivityBackfill(repositories, scope, now),
    },
    fetchFn: fetchForWorker,
    scope,
    repositories,
    imageStore,
    metadataCache,
    edit,
    steam,
    ...(tmdb
      ? {
          imports: createImportServices(
            tmdb,
            fetchForWorker,
            repositories,
            {
              images: imageStore,
              openLibraryLanguage: config.openLibraryLanguage,
              games:
                igdbClient && igdbGames && gameArtwork
                  ? { client: igdbClient, adder: igdbGames, artwork: gameArtwork }
                  : undefined,
            },
            logger,
            now,
          ),
        }
      : {}),
    accountDeletion,
    pushNotifierFor,
    reviewAlerts,
    reviewReminders: new ReviewReminders(repositories.reviewReminders, logger, now),
    scheduled: new ScheduledTick({
      accounts: accountDeletion,
      community: repositories.community,
      connectorWatch: new ConnectorSilenceWatch(
        OWNER_ID,
        new D1ConnectorSilenceRepository(env.DB),
        pushNotifierFor(OWNER_ID),
        logger,
      ),
      reviewReminders: new ReviewReminderJob(repositories.reviewReminders, reviewAlerts),
      ...(communityPush ? { communityPush } : {}),
      ...(tmdb
        ? { titleDetails: new TitleDetailsBackfill(repositories.titleDetails, tmdb, logger) }
        : {}),
      ...(gameArtwork ? { artwork: gameArtwork } : {}),
      ...(seasonCatalogs ? { seasonCatalogs } : {}),
      ...(catalogRefresh ? { catalogRefresh } : {}),
      ...(steam.refresh ? { steamRefresh: steam.refresh } : {}),
      ...(steam.backlog ? { steamBacklog: steam.backlog } : {}),
      seasonCache: new SeasonCacheJob(repositories.users, scope, edit.seasonCache, logger),
      orderingCleanup: new UnusedOrderingsCleanup(repositories.seasons, logger),
      logger,
    }),
  };
}
