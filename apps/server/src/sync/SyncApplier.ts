import {
  normalizeEpisodeWatches,
  readViewings,
  sameEpisodeWatches,
  type EpisodeWatches,
  type PlannedEpisodePosition,
  viewingsFromDates,
  type EntityRef,
  type Season,
  type SeasonChange,
  type Series,
  type SyncApplyResult,
  type SyncPlan,
} from '@metrack/domain';
import { ActivityRecorder } from '../community/ActivityRecorder.js';
import { emptyMovie, emptySeason, emptySeries } from '../media/emptyEntities.js';
import { mergeMovieViewings } from './mergeMovieViewings.js';
import { EntryWriteConflict } from '../storage/EntryWriteConflict.js';
import { SharedCatalogError } from '../storage/SharedCatalogError.js';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';
import type { StoredEpisodeWatches } from '../storage/repositories/StoredEpisodeWatches.js';
import type { UpdateOptions } from '../storage/repositories/UpdateOptions.js';
import type { TransactionRunner } from '../storage/repositories/TransactionRunner.js';
import type { SyncApplyOutcome } from './SyncApplyOutcome.js';
import type { SyncTargets } from './SyncTargets.js';

export const SYNC_SOURCE = 'jellyfin';

/**
 * Writes a sync plan through the repositories in one transaction. Only the fields the plan carries are
 * written, so ratings, reviews, notes and artwork are never touched. Every movie viewing and every season it
 * completes is marked as pending review, and the outcome lists the ones that were not pending before. On a title
 * other users have too, the shared catalog row is left alone: external ids and season numbers keep their catalog
 * value, and the season title, air date and episode count the library has become this user's overrides.
 */
export class SyncApplier {
  private readonly activity = new ActivityRecorder();

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly targets: SyncTargets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async apply(plan: SyncPlan): Promise<SyncApplyOutcome> {
    const result: SyncApplyResult = {
      moviesCreated: 0,
      moviesUpdated: 0,
      seriesCreated: 0,
      seriesUpdated: 0,
      seasonsCreated: 0,
      seasonsUpdated: 0,
      unlinkedAdded: 0,
    };
    const created: EntityRef[] = [];
    const pending: ReviewSubject[] = [];
    await this.transactions.run(() => this.write(plan, result, created, pending));
    return { result, created, pending };
  }

  private async write(
    plan: SyncPlan,
    result: SyncApplyResult,
    created: EntityRef[],
    pending: ReviewSubject[],
  ): Promise<void> {
    const { movies, series, seasons, unlinked } = this.targets;
    const now = this.now();
    for (const change of plan.movies) {
      const tracking = {
        status: 'completed' as const,
        startedAt: change.startedAt,
        finishedAt: change.finishedAt,
        pendingReview: true,
      };
      if (change.movieId === null) {
        const input = {
          ...emptyMovie(),
          ...tracking,
          rewatches: viewingsFromDates(change.rewatches),
          tmdbId: change.tmdbId,
          jellyfinId: change.jellyfinId,
          title: change.title,
        };
        const movie = await movies.create(input, this.activity.entry(undefined, input, now));
        created.push({ type: 'movie', id: movie.id });
        pending.push({ type: 'movie', id: movie.id });
        result.moviesCreated += 1;
      } else {
        const stored = await movies.get(change.movieId);
        const patch = {
          ...tracking,
          rewatches: mergeMovieViewings(stored?.rewatches ?? [], change.rewatches),
          jellyfinId: change.jellyfinId,
        };
        await movies.update(change.movieId, patch, {
          recordActivity: (before, after) => this.activity.entry(before, after, now),
        });
        if (!stored?.pendingReview) pending.push({ type: 'movie', id: change.movieId });
        result.moviesUpdated += 1;
      }
    }
    for (const change of plan.series) {
      const ids = { tmdbId: change.tmdbId, tvdbId: change.tvdbId, jellyfinId: change.jellyfinId };
      let seriesId = change.seriesId;
      const writesWatches = change.watches !== undefined || change.skipped !== undefined;
      const storedWatches =
        seriesId !== null && (writesWatches || change.watchVersion !== undefined)
          ? await this.targets.episodeWatches.getEntry(seriesId)
          : undefined;
      if (
        change.watchVersion !== undefined &&
        change.watchVersion !== (storedWatches?.version ?? null)
      ) {
        throw new EntryWriteConflict();
      }
      if (seriesId === null) {
        const added = await series.create({ ...emptySeries(), ...ids, title: change.title });
        seriesId = added.id;
        if ((added.entryTmdbEpisodeGroup ?? null) !== null) {
          await series.update(seriesId, { entryTmdbEpisodeGroup: null });
        }
        created.push({ type: 'series', id: seriesId });
        result.seriesCreated += 1;
      } else {
        await this.updateSeries(seriesId, ids);
        result.seriesUpdated += 1;
      }
      const episodeGroup = (await series.get(seriesId))?.entryTmdbEpisodeGroup ?? null;
      const newSeasons = new Map<SeasonChange, number>();
      for (const season of change.seasons) {
        if (season.seasonId === null) {
          const input = {
            ...emptySeason(),
            ...seasonFields(season),
            seriesId,
            episodeGroup,
            pendingReview: season.completes,
            rewatches: readViewings(season.rewatches ?? []),
            wantsRewatch: season.wantsRewatch ?? false,
            watchedCount:
              season.watchedEpisodes ?? (season.status === 'completed' ? season.episodeCount : 0),
          };
          const added = await seasons.create(input, this.activity.entry(undefined, input, now));
          newSeasons.set(season, added.id);
          result.seasonsCreated += 1;
        }
      }
      const completing = new Map<number, boolean>();
      if (writesWatches) {
        for (const season of change.seasons) {
          if (season.completes && season.seasonId !== null) {
            const stored = await seasons.get(season.seasonId);
            completing.set(season.seasonId, stored?.pendingReview ?? false);
          }
        }
      }
      const version = writesWatches
        ? await this.mergeWatches(
            seriesId,
            storedWatches,
            change.watches ?? {},
            change.skipped,
            now,
            change.episodePositions,
            [...completing.keys()],
          )
        : (storedWatches?.version ?? null);
      const expectedWatches =
        writesWatches || change.watchVersion !== undefined ? { seriesId, version } : undefined;
      const wroteWatches = version !== (storedWatches?.version ?? null);
      for (const season of change.seasons) {
        if (season.seasonId === null) {
          if (season.completes) pending.push({ type: 'season', id: newSeasons.get(season)! });
          continue;
        }
        const stored = await seasons.get(season.seasonId);
        const markedPending = wroteWatches && completing.has(season.seasonId);
        const wasPending = markedPending ? completing.get(season.seasonId) : stored?.pendingReview;
        await this.updateSeason(
          season.seasonId,
          season,
          stored,
          now,
          expectedWatches,
          markedPending,
        );
        if (season.completes && !wasPending) pending.push({ type: 'season', id: season.seasonId });
        result.seasonsUpdated += 1;
      }
      if (change.unmatched) {
        await this.targets.episodeWatches.setUnmatched(seriesId, change.unmatched);
      }
      if (newSeasons.size > 0 && !created.some((r) => r.type === 'series' && r.id === seriesId)) {
        if (((await series.get(seriesId))?.tmdbId ?? null) !== null) {
          created.push({ type: 'series', id: seriesId });
        }
      }
    }
    for (const change of plan.unlinked) {
      await unlinked.create({
        mediaType: change.mediaType,
        title: change.title,
        year: change.year,
        source: SYNC_SOURCE,
        sourceRef: change.jellyfinId,
        createdAt: this.now().toISOString(),
      });
      result.unlinkedAdded += 1;
    }
  }

  private async updateSeries(id: number, ids: Pick<Series, 'tmdbId' | 'tvdbId' | 'jellyfinId'>) {
    try {
      await this.targets.series.update(id, ids);
    } catch (error) {
      if (!(error instanceof SharedCatalogError)) throw error;
      await this.targets.series.update(id, { jellyfinId: ids.jellyfinId });
    }
  }

  private async mergeWatches(
    seriesId: number,
    stored: StoredEpisodeWatches | undefined,
    incoming: EpisodeWatches,
    skipped: readonly string[] | undefined,
    now: Date,
    positions: readonly PlannedEpisodePosition[] | undefined,
    pendingReviewSeasonIds: readonly number[],
  ): Promise<number | null> {
    const before = stored?.watched ?? {};
    const version = stored?.version ?? null;
    const merged = { ...before, ...normalizeEpisodeWatches(incoming) };
    const changed = !sameEpisodeWatches(before, merged);
    const skipChanged =
      skipped !== undefined && JSON.stringify(skipped) !== JSON.stringify(stored?.skipped ?? []);
    if (!changed && !skipChanged && !positions?.length) return version;
    const recording =
      changed || positions?.length
        ? await this.watchActivity(
            seriesId,
            before,
            merged,
            now,
            stored?.positions ?? {},
            positions ?? [],
          )
        : undefined;
    if (!changed && !skipChanged && recording?.positions === undefined) return version;
    await this.targets.episodeWatches.set(
      seriesId,
      merged,
      [],
      skipped,
      changed || skipChanged ? now.toISOString() : undefined,
      { expectedVersion: version, ...recording, pendingReviewSeasonIds },
    );
    return (version ?? -1) + 1;
  }

  private async watchActivity(
    seriesId: number,
    before: EpisodeWatches,
    after: EpisodeWatches,
    now: Date,
    stored: StoredEpisodeWatches['positions'],
    positions: readonly PlannedEpisodePosition[],
  ) {
    const seasons = await this.targets.seasons.listBySeries(seriesId);
    const needsCatalog = Object.keys(after).some((key) => !key.startsWith('s'));
    const catalogs = needsCatalog
      ? ((await this.targets.seasonEpisodes?.listForSeries(seriesId)) ?? [])
      : [];
    const episodes = new Map(catalogs.map((catalog) => [catalog.seasonId, catalog.episodes]));
    return this.activity.watches(
      before,
      after,
      seasons.map((season) => ({ ...season, episodes: episodes.get(season.id) ?? [] })),
      now,
      stored,
      positions,
    );
  }

  private personalExtras(stored: Season | undefined, change: SeasonChange): Partial<Season> {
    const extras: Partial<Season> = {};
    if (change.rewatches) extras.rewatches = readViewings(change.rewatches);
    if (change.wantsRewatch !== undefined) extras.wantsRewatch = change.wantsRewatch;
    if (change.manualTracking !== undefined) extras.manualTracking = change.manualTracking;
    if (change.skippedEpisodes !== undefined) extras.skippedCount = change.skippedEpisodes;
    if (change.watchedEpisodes !== undefined) {
      extras.watchedCount = change.watchedEpisodes;
    } else if (change.status === 'completed') {
      extras.watchedCount = Math.max(stored?.watchedCount ?? 0, change.episodeCount);
    }
    return extras;
  }

  private async updateSeason(
    id: number,
    change: SeasonChange,
    stored: Season | undefined,
    now: Date,
    expectedWatches: UpdateOptions['expectedWatches'],
    markedPending: boolean,
  ) {
    const { seasons } = this.targets;
    const review = this.personalExtras(stored, change);
    if (change.completes && !markedPending) review.pendingReview = true;
    const recordActivity: NonNullable<UpdateOptions['recordActivity']> = (before, after) =>
      this.activity.entry(before, after, now);
    const options = { recordActivity, ...(expectedWatches ? { expectedWatches } : {}) };
    try {
      await seasons.update(id, { ...seasonFields(change), ...review }, options);
    } catch (error) {
      if (!(error instanceof SharedCatalogError)) throw error;
      await seasons.update(
        id,
        {
          jellyfinId: change.jellyfinSeasonId,
          status: change.status,
          startedAt: change.startedAt,
          finishedAt: change.finishedAt,
          ...review,
        },
        options,
      );
      const metadata = {
        title: change.title,
        firstAirDate: change.firstAirDate,
        episodeCount: change.episodeCount,
      };
      const differing = Object.fromEntries(
        Object.entries(metadata).filter(
          ([field, value]) => stored?.[field as keyof Season] !== value,
        ),
      );
      if (Object.keys(differing).length > 0) await seasons.override(id, differing);
    }
  }
}

function seasonFields(change: SeasonChange) {
  return {
    number: change.number,
    tmdbSeasonNumber: change.tmdbSeasonNumber,
    jellyfinId: change.jellyfinSeasonId,
    title: change.title,
    firstAirDate: change.firstAirDate,
    episodeCount: change.episodeCount,
    status: change.status,
    startedAt: change.startedAt,
    finishedAt: change.finishedAt,
  };
}
