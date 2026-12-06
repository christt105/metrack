import type { WrappedBestList } from '../WrappedBestList.js';

/** The best-rated items of one category. */
export interface WrappedBestCard {
  kind: 'best';
  list: WrappedBestList;
}
