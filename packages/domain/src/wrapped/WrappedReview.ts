import type { WrappedItem } from './WrappedItem.js';

/** A review's length in characters and its start as plain text (Markdown stripped, about 220 characters, cut at a word). */
export interface WrappedReview {
  item: WrappedItem;
  length: number;
  excerpt: string;
}
