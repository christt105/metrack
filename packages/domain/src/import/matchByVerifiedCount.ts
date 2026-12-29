import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { SourceWatch } from './SourceWatch.js';

/**
 * The TMDB episode of each watched one when the service's own episode list cannot be had: the same season and number,
 * but only if nothing says the numberings differ. The service must count as many episodes as TMDB has in all, or had
 * aired by `countedOn`, and every season before the last watched one must have been watched up to its last TMDB
 * episode. Otherwise nothing is matched.
 */
export function matchByVerifiedCount(
  watched: readonly SourceWatch[],
  total: number | null,
  countedOn: string,
  target: readonly OrderedEpisode[],
): Map<string, OrderedEpisode> {
  const aired = target.filter(({ airDate }) => airDate !== null && airDate <= countedOn).length;
  if (total === null || total === 0 || (total !== target.length && total !== aired)) {
    return new Map();
  }
  const byPosition = new Map(target.map((e) => [`s${e.seasonNumber}e${e.number}`, e]));
  const regular = watched.filter(({ season }) => season > 0);
  const last = Math.max(0, ...regular.map(({ season }) => season));
  for (let season = 1; season < last; season += 1) {
    const reached = Math.max(0, ...regular.filter((w) => w.season === season).map((w) => w.number));
    const length = target.filter((episode) => episode.seasonNumber === season).length;
    if (reached !== length) return new Map();
  }
  const pairs = new Map<string, OrderedEpisode>();
  for (const { season, number } of regular) {
    const key = `s${season}e${number}`;
    const episode = byPosition.get(key);
    if (!episode) return new Map();
    pairs.set(key, episode);
  }
  return pairs;
}
