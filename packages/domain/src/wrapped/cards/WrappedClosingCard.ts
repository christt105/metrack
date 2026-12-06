import type { WrappedItem } from '../WrappedItem.js';
import type { WrappedTotals } from '../WrappedTotals.js';

/** The last card: covers, totals and how many undated things were left out. */
export interface WrappedClosingCard {
  kind: 'closing';
  year: number;
  covers: WrappedItem[];
  totals: WrappedTotals;
  minutes: number;
  undatedCount: number;
}
