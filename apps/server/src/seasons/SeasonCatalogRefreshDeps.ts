import type { Logger } from '../notify/Logger.js';
import type { CatalogRefreshRepository } from '../storage/repositories/CatalogRefreshRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { SeasonCatalogUpdater } from './SeasonCatalogUpdater.js';
import type { SeriesAiringSource } from './SeriesAiringSource.js';

export interface SeasonCatalogRefreshDeps {
  store: CatalogRefreshRepository;
  source: SeriesAiringSource;
  updater: SeasonCatalogUpdater;
  /** Scoped: a season is read as a user who has it before its catalog is fetched again. */
  seasons: Pick<SeasonRepository, 'get'>;
  scope: UserScope;
  logger: Logger;
  now?: () => Date;
}
