import { catalogRefreshDueAt, needsCatalogRefresh, type NextEpisode } from '@metrack/domain';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import type { CatalogRefreshCandidate } from '../storage/repositories/CatalogRefreshCandidate.js';
import type { CatalogRefreshLimits } from './CatalogRefreshLimits.js';
import { EPISODE_CHUNK_SIZE } from './EpisodeChunkLoader.js';
import type { SeasonCatalogRefreshDeps } from './SeasonCatalogRefreshDeps.js';
import type { SeriesAiring } from './SeriesAiring.js';

/** The most TMDB requests fetching one season's catalog can take: the season, then a chunk of single episodes. */
export const SEASON_FETCH_MAX_REQUESTS = 1 + EPISODE_CHUNK_SIZE;

/** How long a series whose TMDB details could not be read waits before it is tried again. */
export const CATALOG_REFRESH_RETRY_MS = 24 * 60 * 60 * 1000;

/**
 * Keeps the stored episode catalogs of every series in some user's library up to date without anyone opening a
 * season. Each due series costs one TMDB request for its details, which say when it is checked next (a day later
 * while it is active, 30 days otherwise, see `catalogRefreshDueAt`) and give its next episode, stored on the series
 * as the release watcher stores it unless some user follows another episode ordering of it. Then every tracked
 * regular season with a complete catalog that TMDB still lists and `needsCatalogRefresh` picks is fetched again through
 * `SeasonCatalogUpdater`, as a user who has the season, the same way opening it does; seasons of an episode group are
 * left to the staleness rule of opening them. A batch stops at its caps: a series whose seasons do not all fit is
 * not marked as checked and is taken up again by the next batch, which skips the seasons fetched moments ago.
 */
export class SeasonCatalogRefresh {
  private readonly now: () => Date;

  constructor(private readonly deps: SeasonCatalogRefreshDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * Runs one batch and answers how many series it checked, or made progress on. With `graceMs`, a series is only
   * taken once its check is overdue by more than that (a series never checked is always taken), so a fallback runner
   * leaves the series due recently to the main one.
   */
  async runBatch(limits: CatalogRefreshLimits, graceMs = 0): Promise<number> {
    return (await this.process(limits, graceMs)).touched;
  }

  /**
   * Runs one batch for the home connector: `processed` counts the series checked (each one once, by the batch that
   * finishes it), `progressed` is set when it checked none but fetched at least one season again, and `more` tells
   * whether due series were left.
   */
  async runCatchUp(limits: CatalogRefreshLimits): Promise<CatchUpBatch> {
    const { processed, more, progressed } = await this.process(limits, 0);
    return processed === 0 && progressed ? { processed, more, progressed } : { processed, more };
  }

  private async process(
    limits: CatalogRefreshLimits,
    graceMs: number,
  ): Promise<CatchUpBatch & { progressed: boolean; touched: number }> {
    const now = this.now();
    const dueBy = new Date(now.getTime() - graceMs).toISOString();
    const listed = await this.deps.store.listDue(dueBy, limits.series + 1);
    let budget = limits.requests;
    let processed = 0;
    let progressed = false;
    let touched = 0;
    let stopped = false;
    for (const candidate of listed.slice(0, limits.series)) {
      if (budget < 1) {
        stopped = true;
        break;
      }
      budget -= 1;
      let airing: SeriesAiring;
      try {
        airing = await this.deps.source.airing(candidate.tmdbId);
      } catch (error) {
        await this.retryLater(candidate, error, now);
        stopped = true;
        break;
      }
      try {
        const outcome = await this.refresh(candidate, airing, budget, now);
        budget = outcome.budget;
        if (outcome.finished) processed += 1;
        if (outcome.refetched > 0) progressed = true;
        if (outcome.finished || outcome.refetched > 0) touched += 1;
        if (!outcome.finished) {
          stopped = true;
          break;
        }
      } catch (error) {
        await this.retryLater(candidate, error, now);
        stopped = true;
        break;
      }
    }
    const more = stopped || listed.length > limits.series;
    return { processed, more, progressed, touched };
  }

  private async refresh(
    candidate: CatalogRefreshCandidate,
    airing: SeriesAiring,
    budget: number,
    now: Date,
  ): Promise<{ finished: boolean; budget: number; refetched: number }> {
    const seasons = await this.deps.store.listSeasons(candidate.seriesId);
    const next = airing.nextEpisode;
    let refetched = 0;
    for (const season of seasons) {
      const { catalog, trackedBy } = season;
      if (!catalog || !catalog.complete || catalog.refill !== undefined || trackedBy === null) {
        continue;
      }
      const providerNumber = season.tmdbSeasonNumber ?? season.number;
      const provided = airing.seasons.find((s) => s.number === providerNumber);
      if (!provided) continue;
      const listed = provided.episodeCount;
      const providerEpisodeCount = listed !== null && listed > 0 ? listed : null;
      const due = needsCatalogRefresh(
        {
          episodes: catalog.episodes,
          fetchedAt: catalog.fetchedAt,
          providerEpisodeCount,
          holdsNextEpisode: next?.seasonNumber === providerNumber,
        },
        now,
      );
      if (!due) continue;
      if (budget < SEASON_FETCH_MAX_REQUESTS) return { finished: false, budget, refetched };
      budget -= SEASON_FETCH_MAX_REQUESTS;
      await this.deps.scope.run(trackedBy, async () => {
        const row = await this.deps.seasons.get(season.seasonId);
        if (!row) return;
        const updated = await this.deps.updater.refetch(
          row,
          { tmdbId: candidate.tmdbId },
          catalog,
          providerEpisodeCount,
        );
        if (updated) refetched += 1;
      });
    }
    const nextEpisode: NextEpisode | null =
      next === null
        ? null
        : {
            seasonNumber:
              seasons.find((s) => s.tmdbSeasonNumber === next.seasonNumber)?.number ??
              next.seasonNumber,
            episodeNumber: next.episodeNumber,
            airDate: next.airDate,
            name: next.name,
          };
    await this.deps.store.markChecked(
      candidate.seriesId,
      now.toISOString(),
      catalogRefreshDueAt(
        {
          status: airing.status,
          nextEpisodeAirDate: next?.airDate ?? null,
          lastAirDate: airing.lastAirDate,
        },
        now,
      ),
      candidate.otherOrderings ? undefined : nextEpisode,
    );
    return { finished: true, budget, refetched };
  }

  /**
   * Logs why the batch stopped at a series and leaves it for `CATALOG_REFRESH_RETRY_MS`, so a series that keeps
   * failing does not hold up the ones due after it.
   */
  private async retryLater(
    candidate: CatalogRefreshCandidate,
    error: unknown,
    now: Date,
  ): Promise<void> {
    this.deps.logger.error(
      `season catalog refresh stopped at series ${candidate.seriesId}: ${error instanceof Error ? error.message : String(error)}`,
    );
    try {
      await this.deps.store.markChecked(
        candidate.seriesId,
        now.toISOString(),
        new Date(now.getTime() + CATALOG_REFRESH_RETRY_MS).toISOString(),
      );
    } catch (markError) {
      this.deps.logger.error(
        `season catalog refresh could not postpone series ${candidate.seriesId}: ${markError instanceof Error ? markError.message : String(markError)}`,
      );
    }
  }
}
