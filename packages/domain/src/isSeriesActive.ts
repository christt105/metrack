import type { SeriesActivity } from './SeriesActivity.js';

/** How recently the last episode must have aired for a finished series to still count as active. */
export const ACTIVE_SERIES_RECENT_DAYS = 60;

const FINISHED_STATUSES: ReadonlySet<string> = new Set(['Ended', 'Canceled']);

/**
 * Whether new episodes of a series may still appear: its status is not `Ended` or `Canceled`, it has an announced
 * next episode, or an episode aired in the last `ACTIVE_SERIES_RECENT_DAYS` days before `today` (ISO `YYYY-MM-DD`).
 */
export function isSeriesActive(activity: SeriesActivity, today: string): boolean {
  if (activity.status === null || !FINISHED_STATUSES.has(activity.status)) return true;
  if (activity.nextEpisodeAirDate !== null) return true;
  if (activity.lastAirDate === null) return false;
  const since = new Date(Date.parse(today) - ACTIVE_SERIES_RECENT_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return activity.lastAirDate >= since;
}
