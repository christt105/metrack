import type { EpisodePair } from './EpisodePair.js';

/** Whether both services give the episode the same season and number. */
export function hasSamePlace({ source, target }: EpisodePair): boolean {
  return source.season === target.seasonNumber && source.number === target.number;
}
