import type { WrappedPeriod } from './WrappedPeriod.js';

/** The period of the summary of `year`: January 1 to December 31. */
export function wrappedPeriodOf(year: number): WrappedPeriod {
  return { year, start: `${year}-01-01`, end: `${year}-12-31` };
}
