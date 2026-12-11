import { join } from 'node:path';
import { BackupJob } from '../../src/backup/BackupJob.js';
import { BackupService } from '../../src/backup/BackupService.js';
import type { Authenticator } from '../../src/auth/Authenticator.js';
import { SessionService } from '../../src/auth/SessionService.js';
import { MemoryContentVersions } from '../../src/site/MemoryContentVersions.js';
import { NO_CATALOG_VERSION } from './NO_CATALOG_VERSION.js';
import { ConnectorService } from '../../src/sync/ConnectorService.js';
import { SyncApplier } from '../../src/sync/SyncApplier.js';
import { createSqliteRepositories } from '../../src/storage/sqlite/createSqliteRepositories.js';
import type { UserRepository } from '../../src/storage/repositories/UserRepository.js';
import { createSteamServices } from '../../src/steam/createSteamServices.js';
import { AsyncUserScope } from '../../src/users/AsyncUserScope.js';
import { generateVapidKeys } from '../../src/push/generateVapidKeys.js';
import { FakePushServices } from './FakePushServices.js';
import { createTestApi, type TestApi } from './createTestApi.js';
import { pathFetch } from './pathFetch.js';
import { png } from './sampleImages.js';
import { WrappedService } from '../../src/wrapped/WrappedService.js';

const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/original';

/**
 * The full API with the routes `createTestApi` leaves out (auth, backups, the connector) switched
 * on, signing each request in as the user named by its `x-test-user` header. `now` is the clock of the yearly
 * summaries, fixed so their availability does not depend on the day the tests run.
 */
export async function createIsolationApi(
  now: () => Date = () => new Date('2026-12-06T12:00:00Z'),
): Promise<{
  api: TestApi;
  scope: AsyncUserScope;
  push: FakePushServices;
}> {
  const scope = new AsyncUserScope();
  const vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
  let users: UserRepository | undefined;
  let pushServices: FakePushServices | undefined;
  const authenticator: Authenticator = {
    userFor: async (headers) => users?.get(Number(headers.get('x-test-user'))),
  };
  const api = await createTestApi(
    pathFetch({
      [`${TMDB}/movie/603`]: {
        id: 603,
        title: 'Matrix',
        original_title: 'The Matrix',
        release_date: '1999-03-31',
        poster_path: '/p.jpg',
        genres: [{ name: 'Action' }],
      },
      [`${TMDB}/search/movie`]: {
        results: [{ id: 603, title: 'Matrix', release_date: '1999-03-31' }],
      },
      [`${IMG}/p.jpg`]: png(500, 750, 1),
    }).fetch,
    {
      scope,
      authenticator,
      extend: ({ db, dir }) => {
        const repositories = createSqliteRepositories(db, scope);
        users = repositories.users;
        const targets = {
          movies: repositories.movies,
          series: repositories.series,
          seasons: repositories.seasons,
          unlinked: repositories.unlinked,
          episodeWatches: repositories.episodeWatches,
        };
        const logger = { info: () => {}, error: () => {} };
        const push = new FakePushServices(vapid, repositories, scope, logger);
        pushServices = push;
        const service = new BackupService(
          db,
          { dbPath: join(dir, 'metrack.db'), imagesDir: join(dir, 'images') },
          join(dir, 'backups'),
        );
        return {
          steamAchievements: createSteamServices(
            'steam-key',
            async () => new Response('{}', { status: 500 }),
            repositories.videogames,
            repositories.settings,
            repositories.steamLibrary,
            scope,
            new MemoryContentVersions(NO_CATALOG_VERSION),
            { info: () => {}, error: () => {} },
            undefined,
          ).achievements,
          auth: {
            sessions: new SessionService(repositories.sessions, repositories.users),
            users: repositories.users,
            devLogin: true,
          },
          connector: new ConnectorService({
            users: repositories.users,
            settings: repositories.settings,
            targets,
            applier: new SyncApplier(repositories.transactions, targets),
            versions: new MemoryContentVersions(NO_CATALOG_VERSION),
            alerts: repositories.releaseAlerts,
            movieDates: repositories.movieDates,
            dateAlerts: repositories.releaseDateAlerts,
            subscriptions: repositories.pushSubscriptions,
            notifierFor: push.notifierFor,
            scope,
            states: repositories.metadataStates,
          }),
          backup: {
            service,
            job: new BackupJob(service, 5, { notify: async () => true }, logger),
          },
          push: {
            subscriptions: repositories.pushSubscriptions,
            vapid,
            notifierFor: push.notifierFor,
          },
          settings: {
            users: repositories.users,
            settings: repositories.settings,
            profiles: repositories.profiles,
          },
          wrapped: new WrappedService(
            {
              movies: repositories.movies,
              series: repositories.series,
              seasons: repositories.seasons,
              videogames: repositories.videogames,
              books: repositories.books,
              seasonEpisodes: repositories.seasonEpisodes,
              episodeWatches: repositories.episodeWatches,
              steamLibrary: repositories.steamLibrary,
              timeEntries: repositories.timeEntries,
            },
            scope,
            null,
            now,
          ),
        };
      },
    },
  );
  return { api, scope, push: pushServices! };
}
