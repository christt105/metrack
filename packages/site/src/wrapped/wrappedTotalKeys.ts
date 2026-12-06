import type { WrappedTotals } from '@metrack/domain';

/** The counts of a year in the order the cards list them. */
export const WRAPPED_TOTAL_KEYS: readonly (keyof WrappedTotals)[] = [
  'movies',
  'episodes',
  'seasonsFinished',
  'gamesFinished',
  'books',
  'reviews',
  'rewatches',
];
