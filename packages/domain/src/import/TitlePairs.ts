import type { EpisodePair } from './EpisodePair.js';

/** What the titles of two episode lists say. */
export interface TitlePairs {
  /** Pairs with the same title that their place or their date confirms. */
  confirmed: EpisodePair[];
  /** Whether an identical title says that either episode of a pair is another one. */
  contradicts: (pair: EpisodePair) => boolean;
}
