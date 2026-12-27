import { dayNumber } from './dayNumber.js';
import { isWrappedInProgress } from './isWrappedInProgress.js';
import type { WrappedSummary } from './WrappedSummary.js';

/** The summary as told on `today` (`YYYY-MM-DD`): while its year is still running it is marked as in progress and its active days are counted over the days elapsed. It depends on the day, so it is applied to a stored summary each time it is read. */
export function wrappedAsOf(summary: WrappedSummary, today: string): WrappedSummary {
  if (!isWrappedInProgress(summary.year, today)) return summary;
  return {
    ...summary,
    inProgress: true,
    calendar: { ...summary.calendar, days: dayNumber(today) - dayNumber(summary.start) + 1 },
  };
}
