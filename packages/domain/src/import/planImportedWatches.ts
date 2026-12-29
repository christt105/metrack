import { deriveSeriesTracking } from '../deriveSeriesTracking.js';
import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { SeriesSeasonInput } from '../SeriesSeasonInput.js';
import type { ImportedWatchesInput } from './ImportedWatchesInput.js';
import type { ImportedWatchesPlan } from './ImportedWatchesPlan.js';
import { isSettledSeason } from './isSettledSeason.js';
import { keepOwnTracking } from './keepOwnTracking.js';

/**
 * Adds an imported history to what the user recorded of a series. Only episodes with nothing recorded become watched:
 * one already watched, abandoned or skipped is left alone, and so is a season completed without recording its
 * episodes, so importing the same history again adds nothing. The season entries follow `deriveSeriesTracking`, except
 * for what `keepOwnTracking` keeps.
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
  const tracking = new Map(touched.map((season) => [season.seasonId, season.tracking]));
  const updates = deriveSeriesTracking({
    seasons: touched,
    watches,
    skipped: input.skipped,
    before: input.watches,
    today: input.today,
  }).map((update) => {
    const stored = tracking.get(update.seasonId);
    return stored ? keepOwnTracking(stored, update) : update;
  });
  return { watches, updates, added };
}
