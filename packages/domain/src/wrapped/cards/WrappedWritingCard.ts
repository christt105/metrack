import type { WrappedReview } from '../WrappedReview.js';

/** The reviews written and the longest one. The summary does not carry review text; the client reads it from the item. */
export interface WrappedWritingCard {
  kind: 'writing';
  reviews: number;
  longest: WrappedReview;
}
