import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { buildApp } from './api/buildApp.js';
import { DiskStaticFiles } from './web/DiskStaticFiles.js';
import { ApiTokenService } from './auth/ApiTokenService.js';
import { SessionCookieAuthenticator } from './auth/SessionCookieAuthenticator.js';
import { InviteService } from './invites/InviteService.js';
import { GoogleSignIn } from './auth/google/GoogleSignIn.js';
import { SessionService } from './auth/SessionService.js';
import { AsyncUserScope } from './users/AsyncUserScope.js';
import { seedOwnerSettings } from './users/seedOwnerSettings.js';
import { UserJobContext } from './users/UserJobContext.js';
import { CommunityNewsClaimer } from './community/CommunityNewsClaimer.js';
import { CommunityPushDesk } from './community/CommunityPushDesk.js';
import { CommunityPushJob } from './community/CommunityPushJob.js';
import { CommunityPushScheduler } from './community/CommunityPushScheduler.js';
import { pruneCommunityActivity } from './community/pruneCommunityActivity.js';
import { createCommunityActivityBackfill } from './community/createCommunityActivityBackfill.js';
import { CommunityEntryService } from './community/CommunityEntryService.js';
import { CommunityService } from './community/CommunityService.js';
import { FriendProgressService } from './community/FriendProgressService.js';
import { createEditServices } from './api/createEditServices.js';
import { IgdbAvatarProvider } from './avatars/IgdbAvatarProvider.js';
import { SteamGridDbAvatarProvider } from './avatars/SteamGridDbAvatarProvider.js';
import { IgdbImageProvider } from './artwork/IgdbImageProvider.js';
import { SteamGridDbImageProvider } from './artwork/SteamGridDbImageProvider.js';
import { loadConfig } from './config/loadConfig.js';
import { createImageStore } from './images/createImageStore.js';
import { storeOptionsFor } from './images/storeOptionsFor.js';
import { createUserSyncQueues } from './sync/createUserSyncQueues.js';
import { openJellystatPool } from './sync/jellystat/openJellystatPool.js';
import { UserSyncServices } from './sync/UserSyncServices.js';
import { createUserMirrorQueues } from './mirror/createUserMirrorQueues.js';
import { TimerScheduler } from './jobs/TimerScheduler.js';
import { createProviderRegistry } from './providers/createProviderRegistry.js';
import { FakeMovieProvider } from './providers/FakeMovieProvider.js';
import { IgdbClient } from './providers/igdb/IgdbClient.js';
import { SteamGridDbClient } from './providers/steamgriddb/SteamGridDbClient.js';
import { HomeReleaseStore } from './alerts/HomeReleaseStore.js';
import { ReleaseWatcher } from './alerts/ReleaseWatcher.js';
import { ReleaseWatchScheduler } from './alerts/ReleaseWatchScheduler.js';
import { UserReleaseWatchers } from './alerts/UserReleaseWatchers.js';
import { WatchlistService } from './alerts/WatchlistService.js';
import { TmdbReleaseSource } from './providers/tmdb/TmdbReleaseSource.js';
import { GameArtworkBackfill } from './backfill/GameArtworkBackfill.js';
import { SteamLibraryRefreshScheduler } from './steam/SteamLibraryRefreshScheduler.js';
import { GameArtworkScheduler } from './backfill/GameArtworkScheduler.js';
import { CatalogWatchRekeyer } from './seasons/CatalogWatchRekeyer.js';
import { SeasonCatalogBackfill } from './seasons/SeasonCatalogBackfill.js';
import { createSeasonCatalogRefresh } from './seasons/createSeasonCatalogRefresh.js';
import { SeasonCatalogBackfillScheduler } from './seasons/SeasonCatalogBackfillScheduler.js';
import { SeasonCatalogFetcher } from './seasons/SeasonCatalogFetcher.js';
import { TitleDetailsBackfill } from './backfill/TitleDetailsBackfill.js';
import { TitleDetailsScheduler } from './backfill/TitleDetailsScheduler.js';
import { SeasonCacheJob } from './seasons/SeasonCacheJob.js';
import { SeasonCacheScheduler } from './seasons/SeasonCacheScheduler.js';
import { UnusedOrderingsCleanup } from './seasons/UnusedOrderingsCleanup.js';
import { AccountDeletionScheduler } from './account/AccountDeletionScheduler.js';
import { AccountDeletionService } from './account/AccountDeletionService.js';
import { AccountExporter } from './account/AccountExporter.js';
import { createBackupJob } from './backup/createBackupJob.js';
import { BackupScheduler } from './backup/BackupScheduler.js';
import { createBackupService } from './backup/createBackupService.js';
import { createCloudflareUsageScheduler } from './cloudflare-usage/createCloudflareUsageScheduler.js';
import { createOwnerPushNotifier } from './push/createOwnerPushNotifier.js';
import { MigrationRunner } from './storage/MigrationRunner.js';
import { migrations } from './storage/migrations/index.js';
import { createImportServices } from './import/createImportServices.js';
import { createSteamServices } from './steam/createSteamServices.js';
import { IgdbGameProvider } from './titles/IgdbGameProvider.js';
import { createSyncService } from './sync/createSyncService.js';
import { loadSyncConfig } from './sync/loadSyncConfig.js';
import { PushNotifier } from './push/PushNotifier.js';
import { WebPushSender } from './push/WebPushSender.js';
import { LocalPreviewImages } from './site/LocalPreviewImages.js';
import { PreviewRenderer } from './site/PreviewRenderer.js';
import { MemoryContentVersions } from './site/MemoryContentVersions.js';
import { ConnectorService } from './sync/ConnectorService.js';
import { SyncApplier } from './sync/SyncApplier.js';
import { WebhookSecret } from './api/WebhookSecret.js';
import { openDatabase } from './storage/sqlite/openDatabase.js';
import { createSqliteRepositories } from './storage/sqlite/createSqliteRepositories.js';
import { SqliteCatalogVersion } from './storage/sqlite/SqliteCatalogVersion.js';
import { WrappedService } from './wrapped/WrappedService.js';
import { PendingReviewNotifier } from './review-alerts/PendingReviewNotifier.js';
import { ReviewReminderJob } from './review-alerts/ReviewReminderJob.js';
import { ReviewReminderScheduler } from './review-alerts/ReviewReminderScheduler.js';
import { ReviewReminders } from './review-alerts/ReviewReminders.js';

const config = loadConfig(process.env);
const fakeProviders = process.env.METRACK_FAKE_PROVIDERS === 'true';
const fetchForServer: typeof fetch = fakeProviders
  ? (request) =>
      Promise.reject(new Error(`Network access is disabled in fake provider mode: ${request}`))
  : fetch;
const logger = { info: console.log, error: console.error };
const db = openDatabase(join(config.dataDir, 'metrack.db'));
const migrationRunner = new MigrationRunner(db, migrations);
const schemaVersion = migrationRunner.run();

const scope = new AsyncUserScope();
const repositories = createSqliteRepositories(db, scope);
await seedOwnerSettings(repositories.settings, process.env, logger);
const pushSender = config.vapid && new WebPushSender(config.vapid, logger, fetchForServer);
const pushNotifierFor = (userId: number): PushNotifier =>
  new PushNotifier(userId, repositories.pushSubscriptions, scope, pushSender, logger);
const notifier = createOwnerPushNotifier(repositories.pushSubscriptions, scope, pushSender, logger);
const jobs = new UserJobContext({
  timer: new TimerScheduler(),
  scope,
  settings: repositories.settings,
  subscriptions: repositories.pushSubscriptions,
  push: pushSender,
  logger,
});
const { movies, series, seasons, videogames, books, unlinked, releaseAlerts, metadataStates } =
  repositories;
const reviewAlerts = new PendingReviewNotifier({
  settings: repositories.settings,
  titles: { movies, series, seasons, videogames, books },
  scope,
  notifierFor: pushNotifierFor,
  logger,
});
const reviewReminderScheduler = new ReviewReminderScheduler(
  new ReviewReminderJob(repositories.reviewReminders, reviewAlerts),
  logger,
);
const communityNews = new CommunityNewsClaimer(repositories.communityPush);
const communityPush = pushSender && new CommunityPushJob(communityNews, pushNotifierFor);
const communityPushDesk =
  pushSender &&
  new CommunityPushDesk(communityNews, repositories.pushSubscriptions, scope, pushSender.publicKey);
const communityPushScheduler = communityPush && new CommunityPushScheduler(communityPush, logger);

const imageStore = createImageStore(
  db,
  join(config.dataDir, 'images'),
  fetchForServer,
  () => new Date(),
  storeOptionsFor(config.images),
);
const steamGridDb = config.steamGridDbToken
  ? new SteamGridDbClient(fetchForServer, config.steamGridDbToken)
  : null;
const igdb = config.igdb && {
  client: new IgdbClient(fetchForServer, config.igdb),
};
const igdbGames =
  igdb &&
  new IgdbGameProvider(igdb.client, videogames, imageStore, steamGridDb, repositories.gameArtwork);
const { metadataCache, titleProviders, imageProviders, avatarProviders, tmdb, linkResolver } =
  createProviderRegistry(
    config,
    fetchForServer,
    repositories,
    imageStore,
    {
      title: igdbGames,
      images: [
        ...(steamGridDb ? [new SteamGridDbImageProvider(steamGridDb)] : []),
        ...(igdb ? [new IgdbImageProvider(igdb.client)] : []),
      ],
      igdb: igdb?.client,
      avatars: [
        ...(igdb ? [new IgdbAvatarProvider(igdb.client)] : []),
        ...(steamGridDb
          ? [new SteamGridDbAvatarProvider(steamGridDb, videogames, igdb?.client ?? null)]
          : []),
      ],
    },
    fakeProviders ? new FakeMovieProvider(movies) : undefined,
  );
let releaseScheduler: ReleaseWatchScheduler | undefined;
if (tmdb && config.alerts.enabled && jobs.canNotify) {
  const source = new TmdbReleaseSource(tmdb);
  releaseScheduler = new ReleaseWatchScheduler(
    new UserReleaseWatchers(
      () => jobs.usersWithDevices(),
      (userId) =>
        new ReleaseWatcher({
          store: new HomeReleaseStore({
            movies,
            series,
            seasons,
            alerts: releaseAlerts,
            movieDates: repositories.movieDates,
            dateAlerts: repositories.releaseDateAlerts,
          }),
          source,
          notifier: jobs.notifier(userId),
          logger: jobs.logger(userId),
          timeZone: config.alerts.timeZone,
          notifyFromHour: config.alerts.notifyFromHour,
        }),
      scope,
      logger,
    ),
    logger,
  );
}
const gameArtwork =
  igdb &&
  new GameArtworkBackfill(repositories.gameArtwork, imageStore, igdb.client, steamGridDb, logger);
const contentVersions = new MemoryContentVersions(new SqliteCatalogVersion(db));
const steam = createSteamServices(
  config.steamApiKey,
  fetchForServer,
  videogames,
  repositories.settings,
  repositories.steamLibrary,
  scope,
  contentVersions,
  logger,
  igdb &&
    igdbGames &&
    gameArtwork && { client: igdb.client, adder: igdbGames, artwork: gameArtwork },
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
  states: metadataStates,
  images: imageStore,
  cache: metadataCache,
  ...(tmdb ? { tmdb } : {}),
  seasonEpisodes: repositories.seasonEpisodes,
  seasonCatalogStore: repositories.seasonCatalogBackfill,
  seasonFiller: repositories.seasonFiller,
  episodeWatches: repositories.episodeWatches,
  transactions: repositories.transactions,
  settings: repositories.settings,
  scope,
  steamLibrary: repositories.steamLibrary,
  linkResolver,
  titleProviders,
  imageProviders,
  avatarProviders,
  fetchFn: fetchForServer,
});

const siteSources = {
  movies,
  series,
  seasons,
  videogames,
  books,
  seasonEpisodes: repositories.seasonEpisodes,
  episodeWatches: repositories.episodeWatches,
  steamLibrary: repositories.steamLibrary,
  timeEntries: repositories.timeEntries,
};

const { config: syncConfig, missing: syncMissing } = loadSyncConfig(process.env);
const jellystatPool = syncConfig ? openJellystatPool(syncConfig.jellystat, logger) : undefined;
const syncServices =
  syncConfig && jellystatPool
    ? new UserSyncServices(repositories.settings, (jellyfinUser) =>
        createSyncService(
          syncConfig,
          jellyfinUser,
          jellystatPool,
          repositories.transactions,
          {
            movies,
            series,
            seasons,
            unlinked,
            seasonEpisodes: repositories.seasonEpisodes,
            episodeWatches: repositories.episodeWatches,
          },
          tmdb && { client: tmdb, metadata: metadataCache },
          fetchForServer,
          config.dataDir,
          (pending) => reviewAlerts.notify(scope.userId(), pending),
        ),
      )
    : undefined;
if (!syncServices) console.log(`Jellyfin sync is disabled, missing: ${syncMissing.join(', ')}`);

const exportSources = { movies, series, seasons, videogames, books, images: imageStore };

const mirrorQueues = createUserMirrorQueues({
  sources: exportSources,
  dataDir: config.dataDir,
  webUrl: config.mirrorWebUrl,
  jobs,
});
const mirrored = await mirrorQueues.markAllDirty();
if (mirrored === 0) console.log('The vault mirror is off: no user has a vault folder set');

const syncQueues =
  syncServices && syncConfig
    ? createUserSyncQueues(
        syncServices,
        jobs,
        syncConfig.webhookDelayMs,
        [mirrorQueues],
        contentVersions,
      )
    : undefined;

const backupService = createBackupService(config, db);
const backupJob = createBackupJob(config, backupService, notifier, logger);
const scheduler = new BackupScheduler(
  backupService,
  backupJob,
  config.backup.intervalHours * 3_600_000,
  logger,
);

const accountDeletion = new AccountDeletionService(
  repositories.accounts,
  repositories.users,
  imageStore,
  config.dataDir,
  logger,
);
const accountScheduler = new AccountDeletionScheduler(accountDeletion, logger);
const seasonCacheScheduler = new SeasonCacheScheduler(
  new SeasonCacheJob(repositories.users, scope, edit.seasonCache, logger),
  logger,
  new UnusedOrderingsCleanup(repositories.seasons, logger),
);
const titleDetailsScheduler = tmdb
  ? new TitleDetailsScheduler(
      new TitleDetailsBackfill(repositories.titleDetails, tmdb, logger),
      logger,
    )
  : undefined;
const seasonCatalogBackfill = tmdb
  ? new SeasonCatalogBackfill(
      repositories.seasonCatalogBackfill,
      repositories.seasonEpisodes,
      new CatalogWatchRekeyer(repositories.seasonCatalogBackfill, repositories.episodeWatches),
      new SeasonCatalogFetcher(tmdb, () => new Date()),
      logger,
    )
  : undefined;
const catalogRefresh = tmdb
  ? createSeasonCatalogRefresh(tmdb, repositories, scope, logger, () => new Date())
  : undefined;
const seasonCatalogScheduler = seasonCatalogBackfill
  ? new SeasonCatalogBackfillScheduler(seasonCatalogBackfill, logger)
  : undefined;
const steamRefreshScheduler =
  steam.refresh &&
  steam.backlog &&
  new SteamLibraryRefreshScheduler(steam.refresh, steam.backlog, logger);
const gameArtworkScheduler = gameArtwork
  ? new GameArtworkScheduler(gameArtwork, logger)
  : undefined;
const cloudflareUsageScheduler = createCloudflareUsageScheduler(
  process.env,
  config.vapid && notifier,
  config.dataDir,
  logger,
);

const connector = new ConnectorService({
  users: repositories.users,
  settings: repositories.settings,
  targets: {
    movies,
    series,
    seasons,
    unlinked,
    episodeWatches: repositories.episodeWatches,
  },
  applier: new SyncApplier(repositories.transactions, {
    movies,
    series,
    seasons,
    unlinked,
    seasonEpisodes: repositories.seasonEpisodes,
    episodeWatches: repositories.episodeWatches,
  }),
  versions: contentVersions,
  alerts: releaseAlerts,
  movieDates: repositories.movieDates,
  dateAlerts: repositories.releaseDateAlerts,
  subscriptions: repositories.pushSubscriptions,
  notifierFor: pushNotifierFor,
  scope,
  states: metadataStates,
  metadata: metadataCache,
  editor: edit.editor,
  maintenance: {
    ...(seasonCatalogBackfill ? { seasonCatalogs: seasonCatalogBackfill } : {}),
    ...(catalogRefresh ? { catalogRefresh } : {}),
    ...(steam.refresh ? { steamLibrary: steam.refresh } : {}),
    ...(steam.backlog ? { steamAchievements: steam.backlog } : {}),
    ...(communityPushDesk ? { communityPush: communityPushDesk } : {}),
    communityActivity: createCommunityActivityBackfill(repositories, scope),
  },
  reviewAlerts,
});

const sessions = new SessionService(repositories.sessions, repositories.users);
const app = buildApp({
  appVersion: config.appVersion,
  migrationRunner,
  authenticator: new SessionCookieAuthenticator(sessions),
  scope,
  auth: {
    sessions,
    users: repositories.users,
    devLogin: config.devLogin,
    google:
      config.google && new GoogleSignIn(config.google, repositories.users, repositories.invites),
    logger,
  },
  tokens: new ApiTokenService(repositories.apiTokens, repositories.users),
  logger,
  web: existsSync(config.webDir) ? new DiskStaticFiles(config.webDir) : undefined,
  imageStore,
  metadataCache,
  mirrorQueues,
  edit,
  reviewReminders: new ReviewReminders(repositories.reviewReminders, logger),
  backup: { service: backupService, job: backupJob },
  sync: syncServices,
  steam: steam.importer,
  steamAchievements: steam.achievements,
  ...(tmdb
    ? {
        imports: createImportServices(
          tmdb,
          fetchForServer,
          repositories,
          {
            images: imageStore,
            openLibraryLanguage: config.openLibraryLanguage,
            games:
              igdb && igdbGames && gameArtwork
                ? { client: igdb.client, adder: igdbGames, artwork: gameArtwork }
                : undefined,
          },
          logger,
        ),
      }
    : {}),
  syncQueues,
  connector,
  contentVersions,
  community: new CommunityService(
    repositories.community,
    new FriendProgressService(repositories.friendProgress),
  ),
  communityEntries: new CommunityEntryService(
    repositories.entryThreads,
    siteSources,
    repositories.profiles,
    scope,
  ),
  account: {
    exporter: new AccountExporter({ ...repositories, images: imageStore }),
    serverZip: true,
    deletion: accountDeletion,
    profiles: repositories.profiles,
    users: repositories.users,
  },
  invites: new InviteService(repositories.invites, repositories.users),
  userAdmin: { users: repositories.users, deletion: accountDeletion },
  handAddedCatalog: repositories.handAddedCatalog,
  push: {
    subscriptions: repositories.pushSubscriptions,
    vapid: config.vapid,
    notifierFor: pushNotifierFor,
  },
  settings: {
    users: repositories.users,
    settings: repositories.settings,
    profiles: repositories.profiles,
    steamIds: steam.ids,
  },
  syncWebhookSecret: syncConfig?.webhookSecret
    ? new WebhookSecret(syncConfig.webhookSecret)
    : undefined,
  site: {
    profiles: repositories.profiles,
    sources: siteSources,
    publicUrl: config.publicUrl,
    trustForwardedHeaders: true,
    previewImages: new LocalPreviewImages(new PreviewRenderer(), imageStore, fetchForServer),
    contactEmail: config.contactEmail,
  },
  wrapped: new WrappedService(siteSources, scope, null),
  watch: {
    watchlist: new WatchlistService(edit.editor, movies, series, seasons),
    alerts: releaseAlerts,
  },
});

const shutdown = async (): Promise<void> => {
  scheduler.stop();
  accountScheduler.stop();
  clearInterval(activityCleanupTimer);
  seasonCacheScheduler.stop();
  titleDetailsScheduler?.stop();
  seasonCatalogScheduler?.stop();
  gameArtworkScheduler?.stop();
  steamRefreshScheduler?.stop();
  cloudflareUsageScheduler?.stop();
  releaseScheduler?.stop();
  reviewReminderScheduler.stop();
  communityPushScheduler?.stop();
  server.close();
  if ('closeIdleConnections' in server) server.closeIdleConnections();
  await jellystatPool?.end();
  db.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host });
if (config.backup.enabled) {
  scheduler.start();
}
releaseScheduler?.start();
accountScheduler.start();
const pruneActivity = () => void pruneCommunityActivity(repositories.community, logger);
pruneActivity();
const activityCleanupTimer = setInterval(pruneActivity, 60 * 60 * 1000).unref();
seasonCacheScheduler.start();
titleDetailsScheduler?.start();
seasonCatalogScheduler?.start();
gameArtworkScheduler?.start();
steamRefreshScheduler?.start();
cloudflareUsageScheduler?.start();
reviewReminderScheduler.start();
communityPushScheduler?.start();
if (!releaseScheduler)
  console.log(
    'Release alerts are disabled, they need TMDB_API_KEY, the VAPID_* variables and ALERTS_ENABLED not set to false',
  );
if (config.devLogin)
  console.log('Dev login is on: anyone who reaches the web can sign in as any user');
console.log(`metrack listening on ${config.host}:${config.port} (schema v${schemaVersion})`);
