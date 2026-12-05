import { join } from 'node:path';
import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import { CloudflareUsageClient } from './CloudflareUsageClient.js';
import { CloudflareUsageMonitor } from './CloudflareUsageMonitor.js';
import { CloudflareUsageScheduler } from './CloudflareUsageScheduler.js';
import { loadCloudflareUsageConfig } from './loadCloudflareUsageConfig.js';
import { UsageStateStore } from './UsageStateStore.js';

/** Builds the scheduler when the token, the account id and an operator notifier are all set. The caller passes `undefined` when Web Push is not configured. */
export function createCloudflareUsageScheduler(
  env: Record<string, string | undefined>,
  notifier: Notifier | undefined,
  dataDir: string,
  logger: Logger,
): CloudflareUsageScheduler | undefined {
  const config = loadCloudflareUsageConfig(env);
  if (!config) return undefined;
  if (!notifier) {
    logger.info(
      'Cloudflare usage alerts are off: they need the VAPID_* settings besides the token, to send Web Push to the owner',
    );
    return undefined;
  }
  const monitor = new CloudflareUsageMonitor(
    new CloudflareUsageClient(config.token, config.accountId),
    config,
    new UsageStateStore(join(dataDir, 'cloudflare-usage-state.json')),
    notifier,
    logger,
  );
  return new CloudflareUsageScheduler(monitor, logger);
}
