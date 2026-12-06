import type { WrappedItem } from './WrappedItem.js';

/** An item with its running time in minutes. */
export interface WrappedRuntimeItem {
  item: WrappedItem;
  minutes: number;
}
