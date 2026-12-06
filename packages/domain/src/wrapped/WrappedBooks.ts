import type { WrappedDatedItem } from './WrappedDatedItem.js';

/** The books finished in a period (one entry per finished pass), the pages they add up to and how many of them have no page count. */
export interface WrappedBooks {
  count: number;
  pages: number;
  missingPages: number;
  items: WrappedDatedItem[];
}
