import type { WrappedTotals } from './WrappedTotals.js';

/** The previous period's totals and minutes, for the comparison card. */
export interface WrappedComparison {
  year: number;
  totals: WrappedTotals;
  minutes: number;
}
