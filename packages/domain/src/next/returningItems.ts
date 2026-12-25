import type { SeasonEpisodeItem } from '../api/SeasonEpisodeItem.js';
import { isDone } from '../isDone.js';

/**
 * The episodes a returning season still owes: neither watched nor skipped, and dated after `today` or after
 * `fetchedOn`, the day its catalog was fetched.
 */
export function returningItems(
  items: readonly SeasonEpisodeItem[],
  today: string,
  fetchedOn: string,
): SeasonEpisodeItem[] {
  return items.filter(
    (item) =>
      !item.skipped &&
      !isDone(item) &&
      item.airDate !== null &&
      (item.airDate > today || item.airDate > fetchedOn),
  );
}
