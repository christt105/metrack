import type { WrappedPeriod } from './WrappedPeriod.js';

/** The period of the summary of `year`: December 1 of the year before to November 30. */
export function wrappedPeriodOf(year: number): WrappedPeriod {
  return { year, start: `${year - 1}-12-01`, end: `${year}-11-30` };
}
