import type { SeasonTracking } from '../SeasonTracking.js';
import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { ImportedSeason } from './ImportedSeason.js';
import type { ImportedTracking } from './ImportedTracking.js';
import type { ImportLibrarySeason } from './ImportLibrarySeason.js';
import type { ImportSeriesLibrary } from './ImportSeriesLibrary.js';
import type { PlacedWatch } from './PlacedWatch.js';
import { planImportedWatches } from './planImportedWatches.js';
import type { SeriesImportPreview } from './SeriesImportPreview.js';

function trackingOf(season: ImportLibrarySeason | undefined): SeasonTracking {
  return {
    status: season?.status ?? 'planned',
    startedAt: season?.startedAt ?? null,
    finishedAt: season?.finishedAt ?? null,
    rewatches: [],
    wantsRewatch: false,
  };
}

/**
 * Works out what importing `placed` would add to a series, with the same rules the server writes by. `episodes` are
 * all the episodes known of the series, `library` what the user already has of it and `tracking` what the history
 * says of each season as a whole, by season number. A season the library lacks is always something to add then.
 */
export function previewSeriesImport(
  placed: readonly PlacedWatch[],
  episodes: readonly OrderedEpisode[],
  library: ImportSeriesLibrary | null,
  today: string,
  tracking: ReadonlyMap<number, ImportedTracking> = new Map(),
): SeriesImportPreview {
  const stored = new Map((library?.seasons ?? []).map((season) => [season.number, season]));
  const idOf = new Map<string, string>();
  for (const episode of episodes) {
    const own = stored.get(episode.seasonNumber)?.ownNumber;
    if (own !== undefined) idOf.set(`s${own}e${episode.number}`, String(episode.tmdbId));
  }
  const toId = (key: string): string => idOf.get(key) ?? key;
  const watches: EpisodeWatches = {};
  for (const key of library?.recorded ?? []) watches[toId(key)] = [];
  const incoming = new Map(placed.map((w) => [String(w.episode.tmdbId), w.watchedOn]));
  const numbers = [
    ...new Set([...placed.map((w) => w.episode.seasonNumber), ...tracking.keys()]),
  ].sort((a, b) => a - b);
  const plan = planImportedWatches({
    seasons: numbers.map((number) => ({
      seasonId: number,
      tracking: trackingOf(stored.get(number)),
      watchedCount: 0,
      skippedCount: 0,
      episodes: episodes
        .filter((episode) => episode.seasonNumber === number)
        .map((episode) => ({ key: String(episode.tmdbId), airDate: episode.airDate })),
    })),
    watches,
    skipped: (library?.skipped ?? []).map(toId),
    incoming,
    tracking,
    ratings: new Map(numbers.map((number) => [number, stored.get(number)?.rating ?? null])),
    today,
  });
  const added = new Set(plan.added);
  const updates = new Map(plan.updates.map((update) => [update.seasonId, update]));
  const seasons = numbers.flatMap((number) => {
    const own = episodes.filter(
      (episode) => episode.seasonNumber === number && added.has(String(episode.tmdbId)),
    );
    const imported = tracking.get(number);
    const changes = imported !== undefined && (updates.has(number) || !stored.has(number));
    return own.length === 0 && !changes ? [] : [{ number, own, imported }];
  });
  return {
    seasons: seasons.map(({ number, own }) => {
      const update = updates.get(number);
      return {
        number,
        status:
          update?.tracking.status ??
          stored.get(number)?.status ??
          (own.length > 0 ? 'in_progress' : 'planned'),
        added: own.length,
        ...(update?.rating === undefined ? {} : { rating: update.rating }),
      };
    }),
    watches: seasons.map(({ number, own, imported }): ImportedSeason => ({
      number,
      episodes: own.map(({ tmdbId }) => ({
        tmdbId,
        watchedOn: incoming.get(String(tmdbId)) ?? null,
      })),
      ...(imported === undefined ? {} : { tracking: imported }),
    })),
    added: added.size,
    known: incoming.size - added.size,
  };
}
