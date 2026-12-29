import type { EpisodePair } from './EpisodePair.js';
import { groupBy } from './groupBy.js';
import { hasSamePlace } from './hasSamePlace.js';
import type { ImportEpisode } from './ImportEpisode.js';
import type { ShiftedSeasons } from './ShiftedSeasons.js';
import type { SourceEpisode } from './SourceEpisode.js';

/**
 * Finds the seasons where a place does not name the same episode on both sides: on some day each side has an episode
 * the other numbers differently, or a title is at another place.
 */
export function findShiftedSeasons(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  titled: readonly EpisodePair[],
): ShiftedSeasons {
  const shifted = { source: new Set<number>(), target: new Set<number>() };
  const targets = groupBy(target, ({ airDate }) => airDate);
  for (const [day, episodes] of groupBy(source, ({ airDate }) => airDate)) {
    const sameDay = targets.get(day) ?? [];
    const shared = episodes.filter((episode) =>
      sameDay.some((other) => hasSamePlace({ source: episode, target: other })),
    ).length;
    if (shared === Math.min(episodes.length, sameDay.length)) continue;
    for (const { season } of episodes) shifted.source.add(season);
    for (const { seasonNumber } of sameDay) shifted.target.add(seasonNumber);
  }
  for (const pair of titled) {
    if (hasSamePlace(pair)) continue;
    shifted.source.add(pair.source.season);
    shifted.target.add(pair.target.seasonNumber);
  }
  return shifted;
}
