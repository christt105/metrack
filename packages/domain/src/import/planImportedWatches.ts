import { deriveSeriesTracking } from '../deriveSeriesTracking.js';
import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { SeasonEntryUpdate } from '../SeasonEntryUpdate.js';
import type { SeriesSeasonInput } from '../SeriesSeasonInput.js';
import { applyImportedTracking } from './applyImportedTracking.js';
import type { ImportedWatchesInput } from './ImportedWatchesInput.js';
import type { ImportedWatchesPlan } from './ImportedWatchesPlan.js';
import { isSettledSeason } from './isSettledSeason.js';
import { keepOwnTracking } from './keepOwnTracking.js';

/**
 * Adds an imported history to what the user recorded of a series. Only episodes with nothing recorded become watched:
 * one already watched, abandoned or skipped is left alone, and so is a season completed without recording its
 * episodes, so importing the same history again adds nothing. The season entries follow `deriveSeriesTracking`, except
 * for what `keepOwnTracking` keeps and, when the history has `tracking`, what `applyImportedTracking` fills in.
 */
export function planImportedWatches(input: ImportedWatchesInput): ImportedWatchesPlan {
  const skipped = new Set(input.skipped);
  const watches: EpisodeWatches = { ...input.watches };
  const added: string[] = [];
  const touched: SeriesSeasonInput[] = [];
  for (const season of input.seasons) {
    const recorded = season.episodes.some(({ key }) => key in input.watches);
    if (isSettledSeason(season.tracking.status, recorded)) continue;
    const before = added.length;
    for (const { key } of season.episodes) {
      const watchedOn = input.incoming.get(key);
      if (watchedOn === undefined || key in watches || skipped.has(key)) continue;
      watches[key] = watchedOn === null ? [] : [{ startedAt: watchedOn, finishedAt: watchedOn }];
      added.push(key);
    }
    if (added.length > before) touched.push(season);
  }
  const derived = new Map(
    deriveSeriesTracking({
      seasons: touched,
      watches,
      skipped: input.skipped,
      before: input.watches,
      today: input.today,
    }).map((update) => [update.seasonId, update]),
  );
  const updates = input.seasons.flatMap((season): SeasonEntryUpdate[] => {
    const { seasonId, tracking, watchedCount, skippedCount } = season;
    const own = derived.get(seasonId);
    const update = own && keepOwnTracking(tracking, own);
    const imported = input.tracking?.get(seasonId);
    if (imported === undefined) return update ? [update] : [];
    const filled = applyImportedTracking(
      tracking,
      input.ratings?.get(seasonId) ?? null,
      update ?? { seasonId, watchedCount, skippedCount, tracking, completes: false },
      imported,
    );
    return filled ? [filled] : update ? [update] : [];
  });
  return { watches, updates, added };
}
