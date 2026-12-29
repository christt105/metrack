import {
  applyImportedTracking,
  episodeKey,
  planImportedWatches,
  type ImportedSeason,
  type ImportedSeriesItem,
  type ImportOutcome,
  type Season,
  type SeasonEpisodes,
  type SeasonTracking,
  type Series,
} from '@metrack/domain';
import type { SeasonCatalogUpdater } from '../seasons/SeasonCatalogUpdater.js';
import { EntryWriteConflict } from '../storage/EntryWriteConflict.js';
import type { EpisodeWatchRepository } from '../storage/repositories/EpisodeWatchRepository.js';
import type { SeasonEpisodesRepository } from '../storage/repositories/SeasonEpisodesRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { IMPORT_BUDGET } from './IMPORT_BUDGET.js';
import type { ImportedSeriesStore } from './ImportedSeriesStore.js';
import type { ReadySeason } from './ReadySeason.js';
import type { SubrequestBudget } from './SubrequestBudget.js';

/** A stored catalog older than this is fetched again when it lacks an imported episode. */
const CATALOG_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Records the imported episodes of one series, as many seasons as fit in the request; the rest come back as
 * `pendingSeasons` to be sent again. Every episode is checked against the TMDB episodes of its season, so none is
 * written where it does not exist, and `planImportedWatches` leaves alone what the user already recorded. Nothing
 * goes to the community feed or to the pending reviews, and the last activity of the series is the day of the
 * latest imported episode, or of the season dates when no episode has one, not today. A season TMDB does not answer for
 * is left out, with an `error`.
 */
export class SeriesWatchImporter {
  constructor(
    private readonly store: ImportedSeriesStore,
    private readonly series: SeriesRepository,
    private readonly seasons: SeasonRepository,
    private readonly catalogs: SeasonEpisodesRepository,
    private readonly updater: SeasonCatalogUpdater,
    private readonly watches: EpisodeWatchRepository,
    private readonly now: () => Date,
  ) {}

  async import(item: ImportedSeriesItem, budget: SubrequestBudget): Promise<ImportOutcome> {
    const start =
      IMPORT_BUDGET.findSeries +
      IMPORT_BUDGET.createSeries +
      IMPORT_BUDGET.resetOrdering +
      IMPORT_BUDGET.createSeason;
    if (!budget.fits(start)) {
      return { key: item.key, result: 'deferred', added: 0, rejected: 0 };
    }
    budget.spend(IMPORT_BUDGET.findSeries);
    const stored = await this.series.findByTmdbId(item.tmdbId);
    if (stored) budget.spend(IMPORT_BUDGET.readSeries);
    const recorded = stored ? ((await this.watches.getEntry(stored.id))?.watched ?? {}) : {};
    const seasons = stored
      ? await this.seasons.listByOrdering(stored.id, stored.entryTmdbEpisodeGroup ?? null)
      : [];
    const rows = new Map(seasons.map((season) => [providerNumber(season), season]));
    const pending = item.seasons.flatMap((season): ImportedSeason[] => {
      const missing = season.episodes.some(({ tmdbId }) => !(String(tmdbId) in recorded));
      if (missing) return [season];
      return hasTrackingToAdd(season, rows.get(season.number)) ? [{ ...season, episodes: [] }] : [];
    });
    if (pending.length === 0) return { key: item.key, result: 'skipped', added: 0, rejected: 0 };
    const wanted = new Set(pending.map(({ number }) => number));
    const present = stored && [...wanted].every((number) => rows.has(number));
    const state =
      stored && present
        ? { series: stored, seasons, complete: true }
        : await this.store.ensure(
            item.tmdbId,
            stored && { series: stored, seasons },
            wanted,
            budget,
          );
    const created = !present && pending.some(({ tracking }) => tracking !== undefined);
    const outcome = state.complete
      ? await this.importSeasons(item.key, state.series, state.seasons, pending, budget)
      : this.partial(item.key, pending);
    if (!created) return outcome;
    const result = outcome.result === 'skipped' ? 'imported' : outcome.result;
    return { ...outcome, result, changed: true };
  }

  private async importSeasons(
    key: string,
    series: Series,
    seasons: readonly Season[],
    pending: readonly ImportedSeason[],
    budget: SubrequestBudget,
  ): Promise<ImportOutcome> {
    const byNumber = new Map(seasons.map((season) => [providerNumber(season), season]));
    const ready: ReadySeason[] = [];
    let rejected = 0;
    let unanswered = false;
    let done = 0;
    for (const wanted of pending) {
      const season = byNumber.get(wanted.number);
      if (!season) {
        rejected += wanted.episodes.length;
        done += 1;
        continue;
      }
      const reserved = IMPORT_BUDGET.writeWatches + (ready.length + 1) * IMPORT_BUDGET.writeSeason;
      if (wanted.episodes.length === 0) {
        if (!budget.fits(reserved)) break;
        done += 1;
        ready.push({ wanted, season, episodes: [] });
        continue;
      }
      const read = IMPORT_BUDGET.readCatalog + IMPORT_BUDGET.fetchCatalogChunk;
      if (!budget.fits(read + reserved)) break;
      const catalog = await this.catalog(season, series, wanted, budget);
      if (catalog && !catalog.complete) break;
      done += 1;
      if (!catalog) {
        unanswered = true;
        continue;
      }
      const ids = new Set(catalog.episodes.map((episode) => episode.tmdbId));
      rejected += wanted.episodes.filter(({ tmdbId }) => !ids.has(tmdbId)).length;
      ready.push({ wanted, season, episodes: catalog.episodes });
    }
    const written =
      ready.length === 0
        ? { added: 0, changed: false }
        : await this.write(series.id, ready, budget);
    if (written === null) return this.partial(key, pending);
    const { added } = written;
    const changed = written.changed ? { changed: true as const } : {};
    const error = unanswered ? 'TMDB did not answer for every season' : undefined;
    if (done < pending.length) {
      const rest = this.partial(key, pending.slice(done), added, rejected);
      return { ...rest, ...changed, ...(error === undefined ? {} : { error }) };
    }
    if (error !== undefined) return { key, result: 'failed', added, ...changed, rejected, error };
    const result = added > 0 || written.changed ? 'imported' : 'skipped';
    return { key, result, added, ...changed, rejected };
  }

  private partial(
    key: string,
    pending: readonly ImportedSeason[],
    added = 0,
    rejected = 0,
  ): ImportOutcome {
    const pendingSeasons = pending.map(({ number }) => number);
    return { key, result: 'partial', added, rejected, pendingSeasons };
  }

  private async catalog(
    season: Season,
    series: Series,
    wanted: ImportedSeason,
    budget: SubrequestBudget,
  ): Promise<SeasonEpisodes | undefined> {
    budget.spend(IMPORT_BUDGET.readCatalog);
    const stored = await this.catalogs.get(season.id);
    if (stored?.complete) {
      const ids = new Set(stored.episodes.map((episode) => episode.tmdbId));
      const age = this.now().getTime() - Date.parse(stored.fetchedAt);
      if (age < CATALOG_MAX_AGE_MS || wanted.episodes.every((e) => ids.has(e.tmdbId)))
        return stored;
    }
    const fetched = (await this.updater.refetch(season, series, stored))?.catalog;
    const whole = fetched?.complete && !fetched.refill && stored?.complete !== false;
    budget.spend(whole ? IMPORT_BUDGET.fetchCatalog : IMPORT_BUDGET.fetchCatalogChunk);
    if (whole && fetched.episodes.length !== season.episodeCount) {
      budget.spend(IMPORT_BUDGET.fixEpisodeCount);
    }
    return fetched ?? (stored?.complete ? stored : undefined);
  }

  /** Answers null when the entry changed meanwhile and nothing was written. */
  private async write(
    seriesId: number,
    ready: readonly ReadySeason[],
    budget: SubrequestBudget,
  ): Promise<{ added: number; changed: boolean } | null> {
    budget.spend(IMPORT_BUDGET.writeWatches + ready.length * IMPORT_BUDGET.writeSeason);
    const entry = await this.watches.getEntry(seriesId);
    const incoming = new Map(
      ready.flatMap(({ wanted }) =>
        wanted.episodes.map(({ tmdbId, watchedOn }) => [String(tmdbId), watchedOn] as const),
      ),
    );
    const plan = planImportedWatches({
      seasons: ready.map(({ season, episodes }) => ({
        seasonId: season.id,
        tracking: trackingOf(season),
        watchedCount: season.watchedCount,
        skippedCount: season.skippedCount,
        episodes: episodes.map((episode) => ({
          key: episodeKey(episode, season.number),
          airDate: episode.airDate,
        })),
      })),
      watches: entry?.watched ?? {},
      skipped: entry?.skipped ?? [],
      incoming,
      tracking: new Map(
        ready.flatMap(({ season, wanted }) =>
          wanted.tracking ? [[season.id, wanted.tracking] as const] : [],
        ),
      ),
      ratings: new Map(ready.map(({ season }) => [season.id, season.rating])),
      today: this.now().toISOString().slice(0, 10),
    });
    if (plan.added.length === 0 && plan.updates.length === 0) return { added: 0, changed: false };
    const dated = plan.added.flatMap((key) => incoming.get(key) ?? []);
    const seasonDays = ready.flatMap(({ wanted: { episodes, tracking } }) =>
      episodes.length === 0 ? [] : (tracking?.finishedOn ?? tracking?.startedOn ?? []),
    );
    const latest = [...dated, ...seasonDays].sort().at(-1);
    const activityAt = latest === undefined ? undefined : `${latest}T00:00:00.000Z`;
    const newer = activityAt !== undefined && activityAt > (entry?.lastActivityAt ?? '');
    try {
      await this.watches.set(
        seriesId,
        plan.watches,
        plan.updates,
        undefined,
        newer ? activityAt : undefined,
        { expectedVersion: entry?.version ?? null },
      );
    } catch (error) {
      if (error instanceof EntryWriteConflict) return null;
      throw error;
    }
    const bySeason = new Map(plan.updates.map((update) => [update.seasonId, update]));
    const changed = ready.some(({ season, wanted }) => {
      return wanted.tracking !== undefined && bySeason.has(season.id);
    });
    return { added: plan.added.length, changed };
  }
}

function providerNumber(season: Season): number {
  return season.tmdbSeasonNumber ?? season.number;
}

function trackingOf(season: Season): SeasonTracking {
  return {
    status: season.status,
    startedAt: season.startedAt,
    finishedAt: season.finishedAt,
    rewatches: season.rewatches,
    wantsRewatch: season.wantsRewatch,
    manual: season.manualTracking ?? null,
  };
}

/** Whether what the history says of a season would change it apart from its episodes, or the library lacks it. */
function hasTrackingToAdd({ tracking }: ImportedSeason, stored: Season | undefined): boolean {
  if (tracking === undefined) return false;
  if (stored === undefined) return true;
  const { id: seasonId, watchedCount, skippedCount, rating } = stored;
  const own = trackingOf(stored);
  const update = { seasonId, watchedCount, skippedCount, tracking: own, completes: false };
  return applyImportedTracking(own, rating, update, tracking) !== null;
}
