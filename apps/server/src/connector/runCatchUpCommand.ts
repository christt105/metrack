import type { Logger } from '../notify/Logger.js';
import { CatchUp } from './CatchUp.js';
import { CloudClient } from './CloudClient.js';
import type { ConnectorConfig } from './ConnectorConfig.js';

/** One catch-up run for the command line; returns the text to print. */
export async function runCatchUpCommand(
  config: ConnectorConfig,
  logger: Logger,
  fetchFn: typeof fetch = fetch,
  pauseMs?: number,
): Promise<string> {
  const totals = await new CatchUp(
    new CloudClient(config.cloudUrl, config.token, fetchFn),
    logger,
    pauseMs,
  ).run();
  return `Caught up ${totals.seasonCatalogs} season catalogs, ${totals.catalogRefresh} series checked, ${totals.steamLibraries} Steam libraries and ${totals.steamAchievements} Steam games in ${totals.calls} requests`;
}
