import type { ImportEpisode } from './ImportEpisode.js';
import type { SourceEpisode } from './SourceEpisode.js';

/** An episode of another service and the TMDB one it may be. */
export interface EpisodePair {
  source: SourceEpisode;
  target: ImportEpisode;
}
