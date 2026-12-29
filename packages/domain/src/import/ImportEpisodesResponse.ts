import type { OrderedEpisode } from '../sync/OrderedEpisode.js';

/** The episodes of some seasons of a TMDB series. */
export interface ImportEpisodesResponse {
  episodes: OrderedEpisode[];
  /** The seasons asked for that TMDB has no document for, or one too large to read at once. */
  unread: number[];
}
