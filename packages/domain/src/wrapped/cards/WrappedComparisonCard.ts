import type { WrappedComparison } from '../WrappedComparison.js';
import type { WrappedTotals } from '../WrappedTotals.js';

/** This period against the previous one. */
export interface WrappedComparisonCard {
  kind: 'comparison';
  year: number;
  totals: WrappedTotals;
  minutes: number;
  previous: WrappedComparison;
}
