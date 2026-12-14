import type { Logger } from '../notify/Logger.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import type { CatalogCandidate } from '../storage/repositories/CatalogCandidate.js';
import type { SeasonCatalogBackfillRepository } from '../storage/repositories/SeasonCatalogBackfillRepository.js';
import type { SeasonEpisodesRepository } from '../storage/repositories/SeasonEpisodesRepository.js';
import type { CatalogWatchRekeyer } from './CatalogWatchRekeyer.js';
import type { SeasonCatalogFetcher } from './SeasonCatalogFetcher.js';

/**
 * The most seasons one batch fetches. A regular season costs one TMDB request and a season over 1 MB up to 16, so
 * two seasons stay under the 50 external subrequests of a Worker invocation.
 */
export const CATALOG_BACKFILL_SEASONS_PER_BATCH = 2;

/** How long a season TMDB could not answer is left alone. */
export const CATALOG_RETRY_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Fills in the shared episode catalogs of tracked seasons that have none, a few per call, with the same fetcher
 * the season endpoints use. The users' watches of a season stored under `s<season>e<episode>` keys move to the
 * TMDB ids of the new catalog in the same write that stores it, for every user with watches of the series whose ordering is the season's (the `s<season>e<episode>` keys of a user on another episode ordering name other episodes and are left alone), so
 * what each user watched does not change. A season TMDB cannot answer is left alone for
 * `CATALOG_RETRY_AFTER_MS` and nothing already stored is deleted. A season too large to read whole only gets a
 * catalog here when one was already started by a user, so a partial catalog is never created in the background.
 */
export class SeasonCatalogBackfill {
  constructor(
    private readonly store: SeasonCatalogBackfillRepository,
    private readonly catalogs: Pick<SeasonEpisodesRepository, 'get'>,
    private readonly rekeyer: CatalogWatchRekeyer,
    private readonly fetcher: SeasonCatalogFetcher,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Runs one batch and answers how many seasons it tried to fetch, including those that failed. */
  async runBatch(limit = CATALOG_BACKFILL_SEASONS_PER_BATCH): Promise<number> {
    return (await this.process(limit)).requested;
  }

  /**
   * Runs one batch for the home connector: `processed` counts the seasons handled, stored or marked as attempted
   * (one that failed with an error is not counted, so a stuck batch reports none), and `more` tells whether
   * candidates were left beyond the batch.
   */
  async runCatchUp(limit = CATALOG_BACKFILL_SEASONS_PER_BATCH): Promise<CatchUpBatch> {
    const { attempted, more } = await this.process(limit);
    return { processed: attempted, more };
  }

  private async process(
    limit: number,
  ): Promise<{ requested: number; attempted: number; more: boolean }> {
    const since = new Date(this.now().getTime() - CATALOG_RETRY_AFTER_MS).toISOString();
    const listed = await this.store.listCandidates(limit + 1, since);
    let requested = 0;
    let attempted = 0;
    for (const candidate of listed.slice(0, limit)) {
      requested += 1;
      try {
        await this.fill(candidate);
        attempted += 1;
      } catch (error) {
        this.logger.error(
          `season catalog backfill stopped at season ${candidate.seasonId}: ${error instanceof Error ? error.message : String(error)}`,
        );
        break;
      }
    }
    return { requested, attempted, more: listed.length > limit };
  }

  private async fill(candidate: CatalogCandidate): Promise<boolean> {
    const previous = await this.catalogs.get(candidate.seasonId);
    const fetched = await this.fetcher.fetch(
      {
        id: candidate.seasonId,
        number: candidate.number,
        episodeGroup: candidate.episodeGroup,
        tmdbSeasonNumber: candidate.tmdbSeasonNumber,
        episodeCount: candidate.episodeCount,
      },
      { tmdbId: candidate.seriesTmdbId },
      previous,
    );
    if (!fetched || (!fetched.complete && previous === undefined)) {
      await this.store.markAttempted(candidate.seasonId, this.now().toISOString());
      return false;
    }
    const rekeyed = await this.rekeyer.rekey(
      {
        seriesId: candidate.seriesId,
        number: candidate.number,
        episodeGroup: candidate.episodeGroup,
      },
      fetched.episodes,
    );
    const setsCount =
      fetched.complete &&
      fetched.refill === undefined &&
      candidate.episodeCount !== fetched.episodes.length;
    await this.store.store(fetched, rekeyed, setsCount ? fetched.episodes.length : undefined);
    return true;
  }
}
