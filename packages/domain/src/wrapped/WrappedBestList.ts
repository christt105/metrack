import type { WrappedBestCategory } from './WrappedBestCategory.js';
import type { WrappedDatedItem } from './WrappedDatedItem.js';

/** The items of a category rated with the highest level present in the period (`rating`, 7 being the crown), in date order; `total` counts them all, `items` holds the first few. */
export interface WrappedBestList {
  category: WrappedBestCategory;
  rating: number;
  total: number;
  items: WrappedDatedItem[];
}
