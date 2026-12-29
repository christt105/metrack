import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { PlacedEntry } from './PlacedEntry.js';

/**
 * The same entry in the episode group the user follows, whose seasons are others: every watched episode is looked up
 * by its TMDB id, and one the group lacks is left out. An entry with nothing watched has no season there, so what it
 * says, unless it is only planned, is left out.
 */
export function moveToOrdering(
  placed: PlacedEntry,
  ordering: readonly OrderedEpisode[],
): PlacedEntry {
  const { entry } = placed;
  if (entry.watched === 0) {
    const left = entry.status === 'planned' ? null : { count: 0, reason: 'unverified' as const };
    return { entry, parts: [], watched: [], left };
  }
  const byId = new Map(ordering.map((episode) => [episode.tmdbId, episode]));
  const watched = placed.watched
    .flatMap(({ tmdbId }) => byId.get(tmdbId) ?? [])
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number);
  const lost = placed.watched.length - watched.length + (placed.left?.count ?? 0);
  const firsts = watched.filter((e, i) => e.seasonNumber !== watched[i - 1]?.seasonNumber);
  return {
    entry,
    parts: firsts.map((episode, index) => ({
      season: episode.seasonNumber,
      offset: episode.number - 1,
      first: index === 0,
      last: index === firsts.length - 1,
    })),
    watched,
    left: lost > 0 ? { count: lost, reason: placed.left?.reason ?? 'missing' } : null,
  };
}
