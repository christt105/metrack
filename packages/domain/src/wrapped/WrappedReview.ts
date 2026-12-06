import type { WrappedItem } from './WrappedItem.js';

/** A review and its length in characters; the client reads the text from the item itself. */
export interface WrappedReview {
  item: WrappedItem;
  length: number;
}
