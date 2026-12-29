import type { AnimePlace } from './AnimePlace.js';
import type { MalEntry } from './MalEntry.js';
import type { PlacedEntry } from './PlacedEntry.js';

/**
 * The season an entry with nothing watched belongs to, or the first one when it counts through all of them.
 * `seasons` are the regular seasons TMDB has of the series; no episode list is needed.
 */
export function placeUnwatchedEntry(
  entry: MalEntry,
  { season, offset }: Pick<AnimePlace, 'season' | 'offset'>,
  seasons: readonly number[],
): PlacedEntry {
  const number = season ?? Math.min(...seasons);
  if (!seasons.includes(number)) {
    return { entry, parts: [], watched: [], left: { count: 0, reason: 'missing' } };
  }
  const part = { season: number, offset, first: true, last: true };
  return { entry, parts: [part], watched: [], left: null };
}
