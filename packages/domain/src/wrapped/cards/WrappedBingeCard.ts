import type { WrappedBinge } from '../WrappedBinge.js';

/** The season of the year, "the marathon". */
export interface WrappedBingeCard {
  kind: 'binge';
  binge: WrappedBinge;
}
