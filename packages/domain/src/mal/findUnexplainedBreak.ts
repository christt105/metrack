import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { AnimePlacesCheck } from './AnimePlacesCheck.js';
import { findSeasonBreaks } from './findSeasonBreaks.js';

/**
 * The first pause, in the seasons before the last one of TMDB, where another season may have been merged: no entry of
 * the table starts at it, and none of the list goes over it with exactly the episodes up to the next one.
 */
export function findUnexplainedBreak(
  { places, entries, seasons }: AnimePlacesCheck,
  episodes: readonly OrderedEpisode[],
): { season: number; offset: number } | null {
  for (const season of [...seasons].sort((a, b) => a - b).slice(0, -1)) {
    const own = episodes
      .filter(({ seasonNumber }) => seasonNumber === season)
      .sort((a, b) => a.number - b.number);
    const starts = places.flatMap((place) => (place.season === season ? place.offset : []));
    const spans = entries.flatMap(({ entry: { total }, place }) => {
      if (place.season !== season) return [];
      const next = Math.min(...starts.filter((start) => start > place.offset), own.length);
      return place.offset + total === next ? [{ start: place.offset, end: next }] : [];
    });
    const unexplained = findSeasonBreaks(own).find(
      ({ from, to }) =>
        !starts.some((start) => start >= from && start <= to) &&
        !spans.some(({ start, end }) => start < from && end > to),
    );
    if (unexplained) return { season, offset: unexplained.from };
  }
  return null;
}
