import type { Season } from '../Season.js';
import type { NextSeasonPick } from './NextSeasonPick.js';

/**
 * The completed seasons that can bring back a series `pickNextSeason` has nothing for, lowest first: those in
 * `awaiting`, the seasons whose catalog has an episode still to watch for. None when the last started season is
 * not completed, so a paused or dropped series stays out. Season 0 never returns.
 */
export function listReturningPicks(
  seasons: readonly Season[],
  awaiting: ReadonlySet<number>,
): NextSeasonPick[] {
  const regular = seasons
    .filter((season) => season.number !== 0)
    .sort((a, b) => a.number - b.number);
  if (regular.filter((season) => season.status !== 'planned').at(-1)?.status !== 'completed')
    return [];
  return regular
    .filter((season) => season.status === 'completed' && awaiting.has(season.id))
    .map((season) => ({
      season,
      rewatchStart: null,
      rewatch: false,
      newSeason: false,
      returning: true,
    }));
}
