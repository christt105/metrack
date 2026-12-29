import type { MediaStatus } from '../MediaStatus.js';
import type { SeasonTracking } from '../SeasonTracking.js';
import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { ImportSeriesLibrary } from './ImportSeriesLibrary.js';
import type { PlacedWatch } from './PlacedWatch.js';
import { planImportedWatches } from './planImportedWatches.js';
import type { SeriesImportPreview } from './SeriesImportPreview.js';

function trackingOf(status: MediaStatus): SeasonTracking {
  return { status, startedAt: null, finishedAt: null, rewatches: [], wantsRewatch: false };
}

/**
 * Works out what importing `placed` would add to a series, with the same rules the server writes by. `episodes` are
 * all the episodes known of the series and `library` what the user already has of it.
 */
export function previewSeriesImport(
  placed: readonly PlacedWatch[],
  episodes: readonly OrderedEpisode[],
  library: ImportSeriesLibrary | null,
  today: string,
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
  const numbers = [...new Set(placed.map((w) => w.episode.seasonNumber))].sort((a, b) => a - b);
  const plan = planImportedWatches({
    seasons: numbers.map((number) => ({
      seasonId: number,
      tracking: trackingOf(stored.get(number)?.status ?? 'planned'),
      watchedCount: 0,
      skippedCount: 0,
      episodes: episodes
        .filter((episode) => episode.seasonNumber === number)
        .map((episode) => ({ key: String(episode.tmdbId), airDate: episode.airDate })),
    })),
    watches,
    skipped: (library?.skipped ?? []).map(toId),
    incoming,
    today,
  });
  const added = new Set(plan.added);
  const statuses = new Map(plan.updates.map((u) => [u.seasonId, u.tracking.status]));
  const seasons = numbers.flatMap((number) => {
    const own = episodes.filter(
      (episode) => episode.seasonNumber === number && added.has(String(episode.tmdbId)),
    );
    return own.length === 0 ? [] : [{ number, own }];
  });
  return {
    seasons: seasons.map(({ number, own }) => ({
      number,
      status: statuses.get(number) ?? stored.get(number)?.status ?? 'in_progress',
      added: own.length,
    })),
    watches: seasons.map(({ number, own }) => ({
      number,
      episodes: own.map(({ tmdbId }) => ({
        tmdbId,
        watchedOn: incoming.get(String(tmdbId)) ?? null,
      })),
    })),
    added: added.size,
    known: incoming.size - added.size,
  };
}
