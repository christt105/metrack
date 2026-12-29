import { shiftDay } from '../community/communityDays.js';
import type { EpisodePair } from './EpisodePair.js';
import { groupBy } from './groupBy.js';
import { hasSamePlace } from './hasSamePlace.js';
import type { ImportEpisode } from './ImportEpisode.js';
import type { ShiftedSeasons } from './ShiftedSeasons.js';
import type { SourceEpisode } from './SourceEpisode.js';

/** The episodes dated at most one day from `day`. */
function around<T>(days: ReadonlyMap<string, T[]>, day: string | null): T[] {
  return day === null ? [] : [-1, 0, 1].flatMap((by) => days.get(shiftDay(day, by)) ?? []);
}

/**
 * Pairs the episodes with the same season and number that are dated one day apart, among those `source` and `target`
 * still have free. A season whose numbering looks shifted is left alone, and so is an episode with another free one
 * as close: in a daily series the next episode is also one day away.
 */
export function pairByNextDay(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  shifted: ShiftedSeasons,
): EpisodePair[] {
  const sourceDays = groupBy(source, ({ airDate }) => airDate);
  const targetDays = groupBy(target, ({ airDate }) => airDate);
  return source.flatMap((episode) => {
    if (shifted.source.has(episode.season) || shifted.target.has(episode.season)) return [];
    const [near, another] = around(targetDays, episode.airDate);
    if (!near || another || !hasSamePlace({ source: episode, target: near })) return [];
    return around(sourceDays, near.airDate).length === 1 ? [{ source: episode, target: near }] : [];
  });
}
