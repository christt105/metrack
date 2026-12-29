import { daysApart } from './daysApart.js';
import type { EpisodePair } from './EpisodePair.js';
import { groupBy } from './groupBy.js';
import type { ImportEpisode } from './ImportEpisode.js';
import type { ShiftedSeasons } from './ShiftedSeasons.js';
import type { SourceEpisode } from './SourceEpisode.js';

/**
 * Pairs by position the seasons with the same number and length on both sides, when no two dates are more than
 * `tolerance` days apart and nothing says the numbering is shifted. Both lists come in order.
 */
export function pairByPosition(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  shifted: ShiftedSeasons,
  tolerance: number,
): EpisodePair[] {
  const targets = groupBy(target, ({ seasonNumber }) => seasonNumber);
  return [...groupBy(source, ({ season }) => season)].flatMap(([number, episodes]) => {
    const season = targets.get(number);
    if (season?.length !== episodes.length || shifted.source.has(number)) return [];
    const pairs = episodes.map((episode, i) => ({
      source: episode,
      target: season[i] as ImportEpisode,
    }));
    const agree = pairs.every(
      (pair) => (daysApart(pair.source.airDate, pair.target.airDate) ?? 0) <= tolerance,
    );
    return agree ? pairs : [];
  });
}
