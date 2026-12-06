import type { WrappedItem } from './WrappedItem.js';

/** An item with the day (`YYYY-MM-DD`) a card places it on. */
export interface WrappedDatedItem {
  item: WrappedItem;
  date: string;
}
