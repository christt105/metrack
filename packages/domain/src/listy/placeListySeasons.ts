import type { ListySeason } from './ListySeason.js';
import type { ListySeasonPlace } from './ListySeasonPlace.js';

const SPECIALS_TITLE =
  /^(specials|especiales|especiais|speciali|spéciaux|épisodes spéciaux|extras)$/i;

/**
 * The TMDB season each watched Listy season would be. The number in Listy is a position in the list: when the first
 * one is the specials, or is missing, the season is one less. `tmdbSeasons` are the regular season numbers, which have
 * to run from 1 up to the one found. With a first position that is not known as the specials, a list longer than TMDB's
 * may still start with them under another name, so nothing of it is placed.
 */
export function placeListySeasons(
  seasons: readonly ListySeason[],
  tmdbSeasons: readonly number[],
): ListySeasonPlace[] {
  const first = seasons.find((season) => season.position === 1);
  const shifted = !first || SPECIALS_TITLE.test(first.title ?? '');
  const unclear = !shifted && Math.max(0, ...seasons.map((s) => s.position)) > tmdbSeasons.length;
  const known = new Set(tmdbSeasons);
  return seasons
    .filter((season) => season.watched?.includes(true))
    .map((season) => {
      const number = shifted ? season.position - 1 : season.position;
      const reachable = Array.from({ length: number }, (_, i) => i + 1).every((n) => known.has(n));
      return { season, number: unclear || !reachable ? null : number };
    });
}
