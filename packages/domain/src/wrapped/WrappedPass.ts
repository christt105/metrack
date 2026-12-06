import type { WrappedItem } from './WrappedItem.js';

/** One pass over an item (its first viewing or a rewatch) that has at least one date. */
export interface WrappedPass<T> {
  source: T;
  item: WrappedItem;
  startedAt: string | null;
  finishedAt: string | null;
  rewatch: boolean;
}
