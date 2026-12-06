import type { WrappedPeriod } from './WrappedPeriod.js';

/** Whether an ISO date, or the day of a timestamp, falls in the period. */
export function inPeriod(date: string | null | undefined, period: WrappedPeriod): boolean {
  if (!date) return false;
  const day = date.slice(0, 10);
  return day >= period.start && day <= period.end;
}
