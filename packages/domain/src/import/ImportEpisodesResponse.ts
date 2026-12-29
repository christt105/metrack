import type { ImportEpisode } from './ImportEpisode.js';

/** The episodes of some seasons of a TMDB series. */
export interface ImportEpisodesResponse {
  episodes: ImportEpisode[];
  /** The seasons asked for that TMDB has no document for, or one too large to read at once. */
  unread: number[];
  /** Those of `unread` that are only too large, and can be read a few episodes at a time. */
  large: number[];
}
