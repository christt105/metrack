import type { PlacedWatch } from '../import/PlacedWatch.js';
import type { OrderedEpisode } from '../sync/OrderedEpisode.js';

/**
 * The episodes a series marked as a whole stands for: every regular one aired by `until`, watched on `watchedOn`.
 * Specials and episodes without an air date are left out.
 */
export function placeListyMarked(
  episodes: readonly OrderedEpisode[],
  until: string,
  watchedOn: string | null,
): PlacedWatch[] {
  return episodes
    .filter((e) => e.seasonNumber > 0 && e.airDate !== null && e.airDate <= until)
    .map((episode) => ({ episode, watchedOn }));
}
