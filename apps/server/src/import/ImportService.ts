import type { ImportItem, ImportOutcome } from '@metrack/domain';
import { HttpError } from '../http/HttpError.js';
import type { Logger } from '../notify/Logger.js';
import { IMPORT_BUDGET } from './IMPORT_BUDGET.js';
import type { MovieWatchImporter } from './MovieWatchImporter.js';
import type { SeriesWatchImporter } from './SeriesWatchImporter.js';
import { SubrequestBudget } from './SubrequestBudget.js';
import type { WorkImporter } from './WorkImporter.js';

/**
 * Writes the history a user brings from another service into the library of the user in scope. It does not know which
 * service: movies and series come matched with TMDB, episodes by their TMDB id, and games and books with IGDB and
 * Open Library.
 */
export class ImportService {
  constructor(
    private readonly movies: MovieWatchImporter,
    private readonly series: SeriesWatchImporter,
    private readonly works: WorkImporter,
    private readonly logger: Logger,
  ) {}

  /**
   * One outcome per item; a failure on one does not stop the others. What does not fit in `IMPORT_BUDGET` comes back
   * `deferred` or `partial`, to be sent again.
   */
  async apply(items: readonly ImportItem[]): Promise<ImportOutcome[]> {
    const budget = new SubrequestBudget(IMPORT_BUDGET.limit - IMPORT_BUDGET.overhead);
    const outcomes: ImportOutcome[] = [];
    for (const item of items) outcomes.push(await this.applyOne(item, budget));
    return outcomes;
  }

  private async applyOne(item: ImportItem, budget: SubrequestBudget): Promise<ImportOutcome> {
    try {
      if (item.kind === 'movie') return await this.movies.import(item, budget);
      if (item.kind === 'series') return await this.series.import(item, budget);
      return await this.works.import(item, budget);
    } catch (error) {
      const id = 'tmdbId' in item ? item.tmdbId : (item.externalId ?? item.entryId);
      this.logger.error(`Importing ${item.kind} ${id} failed: ${String(error)}`);
      const message =
        error instanceof HttpError ? 'The service could not be read' : 'It could not be saved';
      return { key: item.key, result: 'failed', added: 0, rejected: 0, error: message };
    }
  }
}
