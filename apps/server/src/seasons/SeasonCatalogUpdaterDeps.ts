import type { SeasonCatalogBackfillRepository } from '../storage/repositories/SeasonCatalogBackfillRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { CatalogWatchRekeyer } from './CatalogWatchRekeyer.js';
import type { SeasonCatalogFetcher } from './SeasonCatalogFetcher.js';

export interface SeasonCatalogUpdaterDeps {
  fetcher: SeasonCatalogFetcher;
  /** Stores a catalog with the watches that move to its ids in one atomic write. */
  store: Pick<SeasonCatalogBackfillRepository, 'store'>;
  rekeyer: CatalogWatchRekeyer;
  /** Scoped: reading the season again and writing its episode count need a user who has it. */
  seasons: SeasonRepository;
  now: () => Date;
}
