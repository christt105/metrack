import type { AnimePlacesCheck } from './AnimePlacesCheck.js';

/**
 * The TMDB seasons whose episodes `settleAnimePlaces` needs. None when TMDB has every season of the table, which is
 * the usual case.
 */
export function seasonsToCheck({ places, entries, seasons }: AnimePlacesCheck): number[] {
  if (places.every(({ season }) => season === null || seasons.includes(season))) return [];
  const last = Math.max(...seasons);
  const used = entries.flatMap(({ place: { season } }) => season ?? []);
  const furthest = Math.max(...used.filter((season) => seasons.includes(season)));
  const mayBeMerged = used.includes(last) && used.includes(last + 1);
  return seasons.filter((season) => season < furthest || (mayBeMerged && season === last));
}
