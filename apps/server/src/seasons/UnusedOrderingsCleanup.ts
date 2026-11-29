import type { Logger } from '../notify/Logger.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';

/** The most orderings one pass deletes. */
export const UNUSED_ORDERINGS_PER_PASS = 5;

/**
 * Deletes the seasons of episode orderings that no user follows and where no user has a season entry, so what
 * someone wrote is never lost and the regular seasons stay. It only touches the database, never TMDB.
 */
export class UnusedOrderingsCleanup {
  constructor(
    private readonly seasons: Pick<SeasonRepository, 'deleteUnusedOrderings'>,
    private readonly logger: Logger,
    private readonly limit = UNUSED_ORDERINGS_PER_PASS,
  ) {}

  /** Runs one pass and answers how many orderings it deleted. */
  async run(): Promise<number> {
    const deleted = await this.seasons.deleteUnusedOrderings(this.limit);
    if (deleted > 0) this.logger.info(`deleted ${deleted} unused season orderings`);
    return deleted;
  }
}
