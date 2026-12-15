import type { Logger } from '../notify/Logger.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import { CATCH_UP_MAX_CALLS } from './CATCH_UP_MAX_CALLS.js';
import { CloudClient } from './CloudClient.js';
import { CloudError } from './CloudError.js';
import type { CatchUpTotals } from './CatchUpTotals.js';

/**
 * Drains the cloud's background backlogs by asking for one small batch at a time: first the missing season catalogs,
 * then the series whose stored catalogs are due a check against TMDB, then the Steam libraries (one user's writes per request), then the Steam achievements, each until it reports nothing left, a batch handles nothing, a request fails or
 * `maxCalls` requests were made. A job the cloud cannot run (501) is skipped, any other failure stops that job and
 * is logged; the next run starts over. Waits `pauseMs` between requests to stay polite with TMDB and Steam. It never
 * rejects and logs one summary line per run.
 */
export class CatchUp {
  constructor(
    private readonly cloud: CloudClient,
    private readonly logger: Logger,
    private readonly pauseMs: number = 1000,
    private readonly maxCalls: number = CATCH_UP_MAX_CALLS,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async run(): Promise<CatchUpTotals> {
    const seasons = await this.drain('season catalogs', () => this.cloud.catchUpSeasonCatalogs());
    const refreshed = await this.drain('season catalog refresh', () =>
      this.cloud.catchUpCatalogRefresh(),
    );
    const libraries = await this.drain('Steam libraries', () => this.cloud.catchUpSteamLibrary());
    const games = await this.drain('Steam achievements', () =>
      this.cloud.catchUpSteamAchievements(),
    );
    const totals = {
      seasonCatalogs: seasons.processed,
      catalogRefresh: refreshed.processed,
      steamLibraries: libraries.processed,
      steamAchievements: games.processed,
      calls: seasons.calls + refreshed.calls + libraries.calls + games.calls,
    };
    this.logger.info(
      `Catch-up: ${totals.seasonCatalogs} season catalogs, ${totals.catalogRefresh} series checked, ${totals.steamLibraries} Steam libraries, ${totals.steamAchievements} Steam games, ${totals.calls} requests`,
    );
    return totals;
  }

  private async drain(
    label: string,
    batch: () => Promise<CatchUpBatch>,
  ): Promise<{ processed: number; calls: number }> {
    let processed = 0;
    let calls = 0;
    while (calls < this.maxCalls) {
      if (calls > 0) await this.sleep(this.pauseMs);
      calls += 1;
      let result: CatchUpBatch;
      try {
        result = await batch();
      } catch (error) {
        if (!(error instanceof CloudError && error.status === 501)) {
          this.logger.error(
            `Catch-up of ${label} stopped: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        break;
      }
      processed += result.processed;
      if (!result.more || (result.processed === 0 && !result.progressed)) break;
    }
    return { processed, calls };
  }
}
