import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { AnimePlacesCheck } from './AnimePlacesCheck.js';
import { findSeasonBreaks } from './findSeasonBreaks.js';

/**
 * Where the seasons the table has after the last one of TMDB start inside it, by their number, when TMDB keeps them
 * there as one. Each has to start at a pause in the dates, with no pause left without an entry, and the counts of the
 * list have to prove every one: an entry that ends right before it, another that starts at it, and none in those
 * seasons that does not go exactly from its place to the next one. Empty when anything is missing. `lastSeason` are
 * the episodes of the last season, in order.
 */
export function findMergedSeasons(
  { places, entries, seasons }: AnimePlacesCheck,
  lastSeason: readonly OrderedEpisode[],
): Map<number, number> {
  const none = new Map<number, number>();
  const last = Math.max(...seasons);
  const lacking = new Set(
    places.flatMap(({ season }) => (season === null || seasons.includes(season) ? [] : season)),
  );
  if (places.some(({ season }) => season === null)) return none;
  const offsetsIn = (number: number): number[] =>
    places.flatMap(({ season, offset }) => (season === number ? offset : []));
  const found = new Map<number, number>();
  const starts = offsetsIn(last);
  for (const { from, to } of findSeasonBreaks(lastSeason)) {
    if (starts.some((start) => start >= from && start <= to)) continue;
    const season = last + found.size + 1;
    const offsets = offsetsIn(season);
    if (from !== to || !offsets.includes(0)) return none;
    found.set(season, from);
    starts.push(...offsets.map((offset) => from + offset));
  }
  if (found.size !== lacking.size) return none;
  const ends = [...starts, lastSeason.length];
  const spans = entries.flatMap(({ entry: { total }, place: { season, offset } }) => {
    const base = season === last ? 0 : found.get(season ?? 0);
    if (base === undefined || total === 0) return [];
    const start = base + offset;
    const end = start + total;
    return [{ start, end, exact: end === Math.min(...ends.filter((next) => next > start)) }];
  });
  const proven = [...found.values()].every(
    (cut) => spans.some(({ start }) => start === cut) && spans.some(({ end }) => end === cut),
  );
  return proven && spans.every(({ exact }) => exact) ? found : none;
}
