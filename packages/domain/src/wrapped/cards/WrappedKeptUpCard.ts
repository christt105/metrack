import type { WrappedKeptUp } from '../WrappedKeptUp.js';

/** The airing season followed most closely. */
export interface WrappedKeptUpCard {
  kind: 'keptUp';
  keptUp: WrappedKeptUp;
}
