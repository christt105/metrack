import type { OrderedEpisode } from '../sync/OrderedEpisode.js';

/** A watched episode whose TMDB episode is known. */
export interface PlacedWatch {
  episode: OrderedEpisode;
  watchedOn: string | null;
}
