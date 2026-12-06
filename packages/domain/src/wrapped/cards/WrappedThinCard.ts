import type { WrappedDatedItem } from '../WrappedDatedItem.js';
import type { WrappedTotals } from '../WrappedTotals.js';

/** The single card of a thin year: whatever there is, compactly. */
export interface WrappedThinCard {
  kind: 'thin';
  totals: WrappedTotals;
  minutes: number;
  playedCount: number;
  first: WrappedDatedItem | null;
  last: WrappedDatedItem | null;
}
