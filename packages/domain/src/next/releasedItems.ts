import type { SeasonEpisodeItem } from '../api/SeasonEpisodeItem.js';
import { hasAired } from '../hasAired.js';

/**
 * The episodes of a season that count as released on `today`. An episode without an air date counts as released,
 * unless an earlier episode of the season is dated after `today`: then it is still to come.
 */
export function releasedItems(
  items: readonly SeasonEpisodeItem[],
  today: string,
): SeasonEpisodeItem[] {
  const firstUpcoming = items.findIndex((item) => item.airDate !== null && item.airDate > today);
  return items.filter(
    (item, index) =>
      hasAired(item, today) &&
      !(item.airDate === null && firstUpcoming >= 0 && index > firstUpcoming),
  );
}
