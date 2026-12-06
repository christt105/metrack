import type { WrappedItem } from './WrappedItem.js';

/** The airing season followed most closely: the smallest mean of days between each episode's air date and its viewing. */
export interface WrappedKeptUp {
  item: WrappedItem;
  episodes: number;
  meanDays: number;
}
