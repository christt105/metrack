import type { WrappedItem } from './WrappedItem.js';

/** How many episodes of a series or season were watched in a period. */
export interface WrappedEpisodeCount {
  item: WrappedItem;
  episodes: number;
}
