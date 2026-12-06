import type { WrappedGameOfYear } from '../WrappedGameOfYear.js';

/** The game of the year, shown with its banner art. */
export interface WrappedGameOfYearCard {
  kind: 'gameOfYear';
  game: WrappedGameOfYear;
}
