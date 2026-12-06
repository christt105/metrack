import type { WrappedCount } from '../WrappedCount.js';

/** The genres and platforms of the games played. */
export interface WrappedGameTasteCard {
  kind: 'gameTaste';
  genres: WrappedCount[];
  platforms: WrappedCount[];
}
