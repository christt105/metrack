import type { SeasonRefreshCheck } from './SeasonRefreshCheck.js';

/** A catalog fetched more recently than this is never fetched again by the background refresh. */
export const CATALOG_REFRESH_MIN_AGE_HOURS = 12;

/**
 * Whether the background refresh should fetch a stored, complete season catalog again: the provider now lists a
 * different number of episodes, the series' next episode belongs to the season, or the catalog has an episode
 * without an air date or with one after the day it was fetched, so an episode that had not aired then is fetched
 * once more after it airs. A catalog fetched in the last `CATALOG_REFRESH_MIN_AGE_HOURS` hours is left alone, so a
 * season opened or refreshed moments ago is not asked for twice. A provider count of 0 is not taken as a change.
 */
export function needsCatalogRefresh(check: SeasonRefreshCheck, now: Date): boolean {
  const fetched = Date.parse(check.fetchedAt);
  if (
    !Number.isNaN(fetched) &&
    now.getTime() - fetched < CATALOG_REFRESH_MIN_AGE_HOURS * 3_600_000
  ) {
    return false;
  }
  const count = check.providerEpisodeCount;
  if (count !== null && count > 0 && count !== check.episodes.length) return true;
  if (check.holdsNextEpisode) return true;
  const fetchedOn = check.fetchedAt.slice(0, 10);
  return check.episodes.some((episode) => episode.airDate === null || episode.airDate > fetchedOn);
}
