import { R2PreviewImages } from '../site/R2PreviewImages.js';
import { registerPreviewConnectorRoutes } from '../site/registerPreviewConnectorRoutes.js';
import type { Hono } from 'hono';
import { CommunityEntryService } from '../community/CommunityEntryService.js';
import { CommunityService } from '../community/CommunityService.js';
import { FriendProgressService } from '../community/FriendProgressService.js';
import { AccountExporter } from '../account/AccountExporter.js';
import { WatchlistService } from '../alerts/WatchlistService.js';
import type { ApiEnv } from '../api/ApiEnv.js';
import { buildApp } from '../api/buildApp.js';
import { ApiTokenService } from '../auth/ApiTokenService.js';
import { SessionCookieAuthenticator } from '../auth/SessionCookieAuthenticator.js';
import { InviteService } from '../invites/InviteService.js';
import { GoogleSignIn } from '../auth/google/GoogleSignIn.js';
import { SessionService } from '../auth/SessionService.js';
import { D1ContentVersions } from '../storage/d1/D1ContentVersions.js';
import { D1PublicRenderCache } from '../storage/d1/D1PublicRenderCache.js';
import { D1WrappedCache } from '../storage/d1/D1WrappedCache.js';
import { SequentialTransactionRunner } from '../storage/SequentialTransactionRunner.js';
import { ConnectorService } from '../sync/ConnectorService.js';
import { SyncApplier } from '../sync/SyncApplier.js';
import { WrappedService } from '../wrapped/WrappedService.js';
import { createWorkerServices } from './createWorkerServices.js';
import { D1SchemaVersion } from './D1SchemaVersion.js';
import type { WorkerEnv } from './WorkerEnv.js';
import type { WorkerServices } from './WorkerServices.js';

/**
 * The same Hono app as the home server, over D1 and R2. Images are always recoded by the browser
 * (`IMAGE_ENCODED_BY=client`). Everything that needs Node, the disk, a timer or a service at home is left out:
 * reading Jellyfin and Jellystat (the home connector does it and writes through `/api/connector`), the vault mirror, backups, and the account export ZIP (the browser
 * builds it from `/api/account/export/data`) and release alerts. The erasing of deleted accounts is not a route: it runs
 * from the Worker's `scheduled` handler, over the same services.
 */
export function createWorkerApp(
  env: WorkerEnv,
  now: () => Date = () => new Date(),
  services: WorkerServices = createWorkerServices(env, now),
): Hono<ApiEnv> {
  const { config, logger, fetchFn, scope, repositories, imageStore, metadataCache, edit } =
    services;
  const { movies, series, seasons, videogames, books } = repositories;
  const contentVersions = new D1ContentVersions(env.DB);
  const targets = {
    movies,
    series,
    seasons,
    unlinked: repositories.unlinked,
    seasonEpisodes: repositories.seasonEpisodes,
    episodeWatches: repositories.episodeWatches,
  };
  const sessions = new SessionService(repositories.sessions, repositories.users);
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
  const renderCache = new D1PublicRenderCache(env.DB, config.appVersion, now);
  const previewImages = new R2PreviewImages(env.IMAGES, renderCache);
  return buildApp({
    appVersion: config.appVersion,
    migrationRunner: new D1SchemaVersion(env.DB),
    authenticator: new SessionCookieAuthenticator(sessions),
    scope,
    auth: {
      sessions,
      users: repositories.users,
      devLogin: config.devLogin,
      google:
        config.google &&
        new GoogleSignIn(config.google, repositories.users, repositories.invites, fetchFn),
      logger,
    },
    tokens: new ApiTokenService(repositories.apiTokens, repositories.users),
    logger,
    imageStore,
    metadataCache,
    edit,
    reviewReminders: services.reviewReminders,
    steam: services.steam.importer,
    steamAchievements: services.steam.achievements,
    ...(services.imports ? { imports: services.imports } : {}),
    account: {
      exporter: new AccountExporter(
        { ...repositories, images: imageStore },
        () => new Date(),
        false,
      ),
      serverZip: false,
      deletion: services.accountDeletion,
      profiles: repositories.profiles,
      users: repositories.users,
    },
    invites: new InviteService(repositories.invites, repositories.users),
    push: {
      subscriptions: repositories.pushSubscriptions,
      vapid: config.vapid,
      notifierFor: services.pushNotifierFor,
    },
    userAdmin: { users: repositories.users, deletion: services.accountDeletion },
    handAddedCatalog: repositories.handAddedCatalog,
    settings: {
      users: repositories.users,
      settings: repositories.settings,
      profiles: repositories.profiles,
      steamIds: services.steam.ids,
    },
    site: {
      profiles: repositories.profiles,
      sources: siteSources,
      publicUrl: config.publicUrl,
      trustForwardedHeaders: false,
      contactEmail: config.contactEmail,
      renderCache,
      previewImages,
    },
    contentVersions,
    community: new CommunityService(
      repositories.community,
      new FriendProgressService(repositories.friendProgress, now),
      now,
    ),
    communityEntries: new CommunityEntryService(
      repositories.entryThreads,
      siteSources,
      repositories.profiles,
      scope,
      now,
    ),
    wrapped: new WrappedService(
      siteSources,
      scope,
      new D1WrappedCache(env.DB, config.appVersion, now),
      now,
    ),
    connectorPreviews: (routes) =>
      registerPreviewConnectorRoutes(
        routes,
        previewImages,
        renderCache,
        () => renderCache.enabledHandles(),
        repositories.profiles,
        siteSources,
        scope,
      ),
    connector: new ConnectorService({
      users: repositories.users,
      settings: repositories.settings,
      targets,
      applier: new SyncApplier(new SequentialTransactionRunner(), targets, now),
      versions: contentVersions,
      alerts: repositories.releaseAlerts,
      movieDates: repositories.movieDates,
      dateAlerts: repositories.releaseDateAlerts,
      subscriptions: repositories.pushSubscriptions,
      notifierFor: services.pushNotifierFor,
      scope,
      states: repositories.metadataStates,
      metadata: metadataCache,
      editor: edit.editor,
      maintenance: services.maintenance,
      reviewAlerts: services.reviewAlerts,
    }),
    watch: {
      watchlist: new WatchlistService(edit.editor, movies, series, seasons),
      alerts: repositories.releaseAlerts,
    },
  });
}
