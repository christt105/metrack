import type { WrappedReview } from './WrappedReview.js';

/** How many reviews belong to the period (see `WrappedTotals`) and the longest of them. */
export interface WrappedWriting {
  reviews: number;
  longest: WrappedReview | null;
}
