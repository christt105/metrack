import type { EpisodePair } from './EpisodePair.js';
import { groupBy } from './groupBy.js';
import type { ImportEpisode } from './ImportEpisode.js';
import { keepAlignedPairs } from './keepAlignedPairs.js';
import { keepInOrder } from './keepInOrder.js';
import type { SourceEpisode } from './SourceEpisode.js';
import type { TitlePairs } from './TitlePairs.js';

/**
 * Pairs the episodes of a day on which both sides have as many, in order. Both lists come in order.
 *
 * Shared days can be a coincidence: when one service dates three episodes on the first day and the other one a week,
 * every later episode shares its day with an earlier one. So the pairs that break the order of the series are left
 * out, and `keepAlignedPairs` checks the rest.
 */
export function pairByDay(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  titles: TitlePairs,
): EpisodePair[] {
  const targets = groupBy(target, ({ airDate }) => airDate);
  const targetOf = new Map<SourceEpisode, ImportEpisode>();
  for (const [day, episodes] of groupBy(source, ({ airDate }) => airDate)) {
    const sameDay = targets.get(day);
    if (sameDay?.length !== episodes.length) continue;
    episodes.forEach((episode, i) => targetOf.set(episode, sameDay[i] as ImportEpisode));
  }
  const pairs = source.flatMap((episode) => {
    const match = targetOf.get(episode);
    return match ? [{ source: episode, target: match }] : [];
  });
  const place = new Map(target.map((episode, i) => [episode, i]));
  const ordered = keepInOrder(pairs, (pair) => place.get(pair.target) as number);
  return keepAlignedPairs(ordered, source, target, titles);
}
