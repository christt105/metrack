import type { ScheduledReleaseChecks } from '../alerts/ScheduledReleaseChecks.js';
import { loadConfig } from '../config/loadConfig.js';
import { UserNotifier } from '../notify/UserNotifier.js';
import { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { TmdbReleaseSource } from '../providers/tmdb/TmdbReleaseSource.js';
import { createD1Repositories } from '../storage/d1/createD1Repositories.js';
import { AsyncUserScope } from '../users/AsyncUserScope.js';
import { createScheduledReleaseChecks } from './createScheduledReleaseChecks.js';
import { stringsOf } from './stringsOf.js';
import type { WorkerEnv } from './WorkerEnv.js';
import { workerFetch } from './workerFetch.js';

/**
 * The release checks of the Worker, built from the bindings alone so the cron trigger that runs them does not
 * pay for the services of the web app. Absent unless `RELEASE_CHECK_BATCH` is a positive number, alerts are
 * enabled and TMDB has a key.
 */
export function createWorkerReleaseChecks(env: WorkerEnv): ScheduledReleaseChecks | undefined {
  const batchSize = Number(env.RELEASE_CHECK_BATCH ?? 0);
  const config = loadConfig({ ...stringsOf(env), IMAGE_ENCODED_BY: 'client' });
  if (!(batchSize > 0) || !config.alerts.enabled || !config.tmdbApiKey) return undefined;
  const logger = { info: console.log, error: console.error };
  const scope = new AsyncUserScope();
  const repositories = createD1Repositories(env.DB, scope);
  const tmdb = new TmdbClient(workerFetch, {
    apiKey: config.tmdbApiKey,
    language: config.tmdbLanguage,
  });
  return createScheduledReleaseChecks({
    db: env.DB,
    scope,
    repositories,
    source: new TmdbReleaseSource(tmdb),
    notifierFor: (userId) =>
      new UserNotifier(repositories.settings, userId, config.ntfyServer, logger, workerFetch),
    logger,
    timeZone: config.alerts.timeZone,
    notifyFromHour: config.alerts.notifyFromHour,
    batchSize,
  });
}
