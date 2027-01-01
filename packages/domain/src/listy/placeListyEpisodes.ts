import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { ListySeasonPlace } from './ListySeasonPlace.js';
import type { ListyUnplaced } from './ListyUnplaced.js';
import type { ListyWatches } from './ListyWatches.js';

/**
 * Places the watched episodes of a Listy series. A season is only used when it has exactly as many episodes as the TMDB
 * one, and then its flags are those episodes in order. `episodes` are all the episodes of the seasons placed, and
 * `unread` the seasons whose list could not be read.
 */
export function placeListyEpisodes(
  places: readonly ListySeasonPlace[],
  episodes: readonly OrderedEpisode[],
  unread: readonly number[],
): ListyWatches {
  const result: ListyWatches = { placed: [], unplaced: [] };
  for (const { season, number } of places) {
    const flags = season.watched ?? [];
    const own = episodes
      .filter((episode) => episode.seasonNumber === number)
      .sort((a, b) => a.number - b.number);
    let reason: ListyUnplaced['reason'] | null = null;
    if (number === null) reason = 'unverified';
    else if (number === 0) reason = 'special';
    else if (unread.includes(number)) reason = 'unread';
    else if (own.length !== flags.length) reason = 'other_length';
    for (const [index, watched] of flags.entries()) {
      if (!watched) continue;
      const episode = own[index];
      if (reason === null && episode) {
        result.placed.push({ episode, watchedOn: season.completedOn });
      } else {
        result.unplaced.push({
          season: number ?? season.position,
          number: index + 1,
          reason: reason ?? 'other_length',
        });
      }
    }
  }
  return result;
}
