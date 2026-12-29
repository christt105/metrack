import { daysApart } from './daysApart.js';
import type { EpisodePair } from './EpisodePair.js';
import { episodeTitleKey } from './episodeTitleKey.js';
import { groupBy } from './groupBy.js';
import { hasSamePlace } from './hasSamePlace.js';
import type { ImportEpisode } from './ImportEpisode.js';
import type { SourceEpisode } from './SourceEpisode.js';
import type { TitlePairs } from './TitlePairs.js';

/**
 * Pairs the episodes whose title is the same and appears once on each side. A title alone does not place an episode:
 * it also needs the same season and number, or dates at most `tolerance` days apart. Without that it can only
 * contradict.
 */
export function pairByTitle(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  tolerance: number,
): TitlePairs {
  const targets = groupBy(target, ({ title }) => episodeTitleKey(title));
  const pairs: EpisodePair[] = [];
  for (const [title, [episode, another]] of groupBy(source, (e) => episodeTitleKey(e.title))) {
    const [match, other] = targets.get(title) ?? [];
    if (episode && match && !another && !other) pairs.push({ source: episode, target: match });
  }
  const targetOf = new Map(pairs.map((pair) => [pair.source, pair.target]));
  const sourceOf = new Map(pairs.map((pair) => [pair.target, pair.source]));
  return {
    confirmed: pairs.filter((pair) => {
      const days = daysApart(pair.source.airDate, pair.target.airDate);
      return hasSamePlace(pair) || (days !== null && days <= tolerance);
    }),
    contradicts: (pair) =>
      (targetOf.get(pair.source) ?? pair.target) !== pair.target ||
      (sourceOf.get(pair.target) ?? pair.source) !== pair.source,
  };
}
