import type { Logger } from '../notify/Logger.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { TmdbReleaseSource } from '../providers/tmdb/TmdbReleaseSource.js';
import type { Repositories } from '../storage/repositories/Repositories.js';
import type { UserScope } from '../users/UserScope.js';
import { CatalogWatchRekeyer } from './CatalogWatchRekeyer.js';
import { SeasonCatalogFetcher } from './SeasonCatalogFetcher.js';
import { SeasonCatalogRefresh } from './SeasonCatalogRefresh.js';
import { SeasonCatalogUpdater } from './SeasonCatalogUpdater.js';

/** Builds the background catalog refresh over the given repositories, asking TMDB through `tmdb`. */
export function createSeasonCatalogRefresh(
  tmdb: TmdbClient,
  repositories: Repositories,
  scope: UserScope,
  logger: Logger,
  now: () => Date,
): SeasonCatalogRefresh {
  const { seasons, seasonCatalogBackfill, episodeWatches } = repositories;
  return new SeasonCatalogRefresh({
    store: repositories.catalogRefresh,
    source: new TmdbReleaseSource(tmdb, now),
    updater: new SeasonCatalogUpdater({
      fetcher: new SeasonCatalogFetcher(tmdb, now),
      store: seasonCatalogBackfill,
      rekeyer: new CatalogWatchRekeyer(seasonCatalogBackfill, episodeWatches),
      seasons,
      now,
    }),
    seasons,
    scope,
    logger,
    now,
  });
}
