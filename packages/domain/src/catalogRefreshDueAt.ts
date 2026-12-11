import { isSeriesActive } from './isSeriesActive.js';
import type { SeriesActivity } from './SeriesActivity.js';

/** Days between two background catalog checks of an active series. */
export const ACTIVE_SERIES_REFRESH_DAYS = 1;

/** Days between two background catalog checks of a series that is no longer active. */
export const INACTIVE_SERIES_REFRESH_DAYS = 30;

/**
 * When the episode catalogs of a series checked at `now` are due to be checked again, as an ISO timestamp: a day
 * later while the series is active (see `isSeriesActive`), 30 days later otherwise.
 */
export function catalogRefreshDueAt(activity: SeriesActivity, now: Date): string {
  const days = isSeriesActive(activity, now.toISOString().slice(0, 10))
    ? ACTIVE_SERIES_REFRESH_DAYS
    : INACTIVE_SERIES_REFRESH_DAYS;
  return new Date(now.getTime() + days * 86_400_000).toISOString();
}
