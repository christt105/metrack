import { daysApart } from '../import/daysApart.js';
import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { SeasonBreak } from './SeasonBreak.js';

const BREAK_DAYS = 60;

/** The pauses of 60 days or more between the episodes of a season, given in order. */
export function findSeasonBreaks(season: readonly OrderedEpisode[]): SeasonBreak[] {
  const breaks: SeasonBreak[] = [];
  let before = -1;
  for (const [index, { airDate }] of season.entries()) {
    if (airDate === null) continue;
    const days = before === -1 ? 0 : (daysApart(season[before]!.airDate, airDate) ?? 0);
    if (days >= BREAK_DAYS) breaks.push({ from: before + 1, to: index });
    before = index;
  }
  return breaks;
}
