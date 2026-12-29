import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { AnimePlace } from './AnimePlace.js';
import type { AnimePlacesCheck } from './AnimePlacesCheck.js';
import { findMergedSeasons } from './findMergedSeasons.js';
import { findUnexplainedBreak } from './findUnexplainedBreak.js';

/**
 * Finds what TMDB merged since the table was made, when the table names seasons TMDB does not have. The answer gives
 * each place as TMDB has it now: moved into the last season when the missing ones are proven to be there, or null when
 * an earlier season may hold two, because every number after that may be another season. Places that count through all
 * the seasons do not depend on their numbers and stay. `episodes` are those of `seasonsToCheck`.
 */
export function settleAnimePlaces(
  check: AnimePlacesCheck,
  episodes: readonly OrderedEpisode[],
): (place: AnimePlace) => AnimePlace | null {
  if (episodes.length === 0) return (place) => place;
  const last = Math.max(...check.seasons);
  const doubt = findUnexplainedBreak(check, episodes);
  const lastSeason = episodes
    .filter(({ seasonNumber }) => seasonNumber === last)
    .sort((a, b) => a.number - b.number);
  const merged = doubt ? new Map<number, number>() : findMergedSeasons(check, lastSeason);
  return (place) => {
    const { season, offset } = place;
    if (season === null) return place;
    if (doubt && (season > doubt.season || (season === doubt.season && offset >= doubt.offset))) {
      return null;
    }
    const start = merged.get(season);
    return start === undefined ? place : { ...place, season: last, offset: start + offset };
  };
}
