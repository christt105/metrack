import type { Series } from '../Series.js';
import type { WrappedEpisodeCount } from './WrappedEpisodeCount.js';
import { seriesItem } from './itemRefs.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedSeasonRun } from './WrappedSeasonRun.js';

/** The series with the most episodes in the period, most first, ties by title. */
export function mostEpisodes(
  runs: readonly WrappedSeasonRun[],
  seriesById: ReadonlyMap<number, Series>,
): WrappedEpisodeCount[] {
  const perSeries = new Map<number, number>();
  for (const run of runs) {
    perSeries.set(run.season.seriesId, (perSeries.get(run.season.seriesId) ?? 0) + run.episodes);
  }
  return [...perSeries]
    .flatMap(([seriesId, episodes]) => {
      const series = seriesById.get(seriesId);
      return series === undefined ? [] : [{ item: seriesItem(series), episodes }];
    })
    .sort((a, b) => b.episodes - a.episodes || a.item.title.localeCompare(b.item.title))
    .slice(0, WRAPPED_LIMITS.topEntries);
}
