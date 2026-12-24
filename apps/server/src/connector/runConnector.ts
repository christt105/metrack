import { PreviewRenderer } from '../site/PreviewRenderer.js';
import { PublicPreviewRefresh } from './PublicPreviewRefresh.js';
import { serve } from '@hono/node-server';
import { WebhookSecret } from '../api/WebhookSecret.js';
import type { Config } from '../config/Config.js';
import type { Logger } from '../notify/Logger.js';
import { LogNotifier } from '../notify/LogNotifier.js';
import type { VapidConfig } from '../push/VapidConfig.js';
import { WebPushSender } from '../push/WebPushSender.js';
import { TimerScheduler } from '../jobs/TimerScheduler.js';
import type { SyncSources } from '../sync/SyncSources.js';
import { ReleaseWatchScheduler } from '../alerts/ReleaseWatchScheduler.js';
import { TmdbReleaseSource } from '../providers/tmdb/TmdbReleaseSource.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { CloudBackupJob } from '../cloudbackup/CloudBackupJob.js';
import { CloudBackupScheduler } from '../cloudbackup/CloudBackupScheduler.js';
import { createCloudBackup } from '../cloudbackup/createCloudBackup.js';
import { createCloudflareUsageScheduler } from '../cloudflare-usage/createCloudflareUsageScheduler.js';
import { loadCloudflareUsageConfig } from '../cloudflare-usage/loadCloudflareUsageConfig.js';
import { CloudImageCleanupJob } from '../cloudcleanup/CloudImageCleanupJob.js';
import { createCloudImageCleanup } from '../cloudcleanup/createCloudImageCleanup.js';
import { AfterBackupTasks } from '../cloudbackup/AfterBackupTasks.js';
import { CloudImageVariantsJob } from '../cloudvariants/CloudImageVariantsJob.js';
import { createCloudImageVariants } from '../cloudvariants/createCloudImageVariants.js';
import { CatchUp } from './CatchUp.js';
import { CommunityPushLoop } from './CommunityPushLoop.js';
import { CloudClient } from './CloudClient.js';
import type { ConnectorConfig } from './ConnectorConfig.js';
import { ConnectorQueue } from './ConnectorQueue.js';
import { ConnectorReleaseAlerts } from './ConnectorReleaseAlerts.js';
import { OperatorDeviceStore } from './OperatorDeviceStore.js';
import { OperatorPushNotifier } from './OperatorPushNotifier.js';
import { publicPushFetch } from './publicPushFetch.js';
import { refreshOperatorDevices } from './refreshOperatorDevices.js';
import { ConnectorStateStore } from './ConnectorStateStore.js';
import { createConnectorApp } from './createConnectorApp.js';
import { describeUserSync } from './describeUserSync.js';
import { FullPass } from './FullPass.js';
import { UserSync } from './UserSync.js';

/**
 * Starts the connector: the webhook endpoint, the queue of pending syncs and the periodic pass over every user.
 * Returns a function that stops the HTTP server and the alert timers; the timers do not keep the process alive.
 * `env` supplies the Cloudflare usage alert settings. Operator alerts go as Web Push straight from here to the owner's
 * devices, which the cloud lists and the connector caches; without `app.vapid` they are only logged, and the community
 * notifications are off.
 */
export function runConnector(
  config: ConnectorConfig,
  app: Pick<Config, 'port' | 'host' | 'vapid'>,
  sources: (jellyfinUser: string) => SyncSources,
  logger: Logger,
  tmdb?: TmdbClient,
  env: Record<string, string | undefined> = process.env,
): () => void {
  const cloud = new CloudClient(config.cloudUrl, config.token);
  const devices = new OperatorDeviceStore(config.dataDir);
  const notifier = new OperatorPushNotifier(
    devices,
    app.vapid && new WebPushSender(app.vapid, logger),
    new LogNotifier(logger),
    logger,
  );
  const scheduler = new TimerScheduler();
  const store = new ConnectorStateStore(config.dataDir);
  const sync = new UserSync(cloud, sources, config.sync.timeZone, logger);
  const queue = new ConnectorQueue(
    async (userId) => {
      const user = (await cloud.users()).find((candidate) => candidate.id === userId);
      return user
        ? describeUserSync(await sync.run(user, true))
        : 'skipped, no Jellyfin user is set';
    },
    store,
    notifier,
    logger,
    scheduler,
    { debounceMs: config.sync.webhookDelayMs },
  );
  const catchUp = new CatchUp(cloud, logger);
  const pass = new FullPass(
    cloud,
    queue,
    store,
    notifier,
    logger,
    scheduler,
    config.passIntervalMs,
    config.sync.webhookDelayMs,
    undefined,
    async () => {
      await refreshOperatorDevices(cloud, devices, logger);
      await catchUp.run();
    },
  );
  if (config.cloudBackup) {
    const backup = createCloudBackup(config.cloudBackup);
    new CloudBackupScheduler(
      backup,
      new CloudBackupJob(backup, notifier, logger),
      config.cloudBackup.time,
      scheduler,
      undefined,
      new AfterBackupTasks([
        ...(config.cloudImageCleanup
          ? [
              new CloudImageCleanupJob(
                createCloudImageCleanup(config.cloudImageCleanup, logger),
                notifier,
                logger,
              ),
            ]
          : []),
        ...(config.cloudImageVariants
          ? [
              new CloudImageVariantsJob(
                createCloudImageVariants(config.cloudImageVariants, logger),
                notifier,
                logger,
              ),
            ]
          : []),
      ]),
    ).start();
    const { hour, minute } = config.cloudBackup.time;
    logger.info(
      `cloud backup on: every day at ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} into ${config.cloudBackup.dir}, keeping ${config.cloudBackup.retention}`,
    );
    if (config.cloudImageCleanup) logger.info('cloud image cleanup on: after each cloud backup');
    if (config.cloudImageVariants) logger.info('cloud image variants on: after each cloud backup');
  }
  const alertScheduler = startReleaseAlerts(config, cloud, tmdb, app.vapid, logger);
  const usageScheduler = createCloudflareUsageScheduler(
    env,
    app.vapid && notifier,
    config.dataDir,
    logger,
  );
  if (usageScheduler) {
    usageScheduler.start();
    const usage = loadCloudflareUsageConfig(env);
    logger.info(
      `cloudflare usage alerts on: every 15 minutes, warning at ${usage?.warnPercent}% and critical at ${usage?.criticalPercent}% of the free plan, as Web Push to the owner`,
    );
  }
  const server = serve({
    fetch: createConnectorApp({
      secret: config.sync.webhookSecret ? new WebhookSecret(config.sync.webhookSecret) : undefined,
      onWebhook: () => pass.queueUsersForWebhook(),
    }).fetch,
    port: app.port,
    hostname: app.host,
  });
  const previews = new PublicPreviewRefresh(cloud, new PreviewRenderer(), config.cloudUrl, logger);
  const stopPreviews = previews.start();
  queue.restore();
  void pass.run();
  logger.info(
    `metrack connector listening on ${app.host}:${app.port}, syncing into ${config.cloudUrl}`,
  );
  return () => {
    stopPreviews();
    alertScheduler?.stop();
    usageScheduler?.stop();
    server.close();
    if ('closeIdleConnections' in server) server.closeIdleConnections();
  };
}

function startReleaseAlerts(
  config: ConnectorConfig,
  cloud: CloudClient,
  tmdb: TmdbClient | undefined,
  vapid: VapidConfig | undefined,
  logger: Logger,
): ReleaseWatchScheduler | undefined {
  const alerts = config.releaseAlerts;
  if (!alerts) return undefined;
  if (!tmdb) {
    logger.error('release alerts are enabled but TMDB_API_KEY is not set, so none are sent');
    return undefined;
  }
  const releases = new ConnectorReleaseAlerts(cloud, new TmdbReleaseSource(tmdb), alerts, logger);
  const community =
    vapid &&
    new CommunityPushLoop(cloud, new WebPushSender(vapid, logger, publicPushFetch()), logger);
  const scheduler = new ReleaseWatchScheduler(
    {
      tick: async () => {
        try {
          await releases.tick();
        } finally {
          await community?.tick();
        }
      },
    },
    logger,
  );
  scheduler.start(alerts.tickMs);
  logger.info(
    `release alerts on: from ${alerts.notifyFromHour}:00 Madrid time, delivered through the cloud as Web Push`,
  );
  logger.info(
    community
      ? 'community notifications on: sent from here on every release alerts tick'
      : 'community notifications are off: the VAPID_* settings are not set',
  );
  return scheduler;
}
