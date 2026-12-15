import type { Logger } from '../notify/Logger.js';
import type { SeasonCatalogBackfill } from './SeasonCatalogBackfill.js';

/** There is no subrequest limit at home, so a tick fetches many seasons at once. */
const HOME_BATCH = 20;

/** Runs one season catalog backfill batch at start and then on a fixed tick. */
export class SeasonCatalogBackfillScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly backfill: SeasonCatalogBackfill,
    private readonly logger: Logger,
  ) {}

  start(tickMs = 60 * 60 * 1000): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** Runs one batch unless one is still going; answers how many seasons it tried to fetch, failed ones included. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return await this.backfill.runBatch(HOME_BATCH);
    } catch (error) {
      this.logger.error(
        `season catalog backfill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
