import { averageRuntime } from './averageRuntime.js';
import type { SeasonEpisodeViewing } from './SeasonEpisodeViewing.js';
import type { SeasonTimeInput } from './SeasonTimeInput.js';

/**
 * Every viewing of every watched episode of a season, rewatches included, with its running time. An episode without a running time takes the season's average, then the series' usual one, and has none when there is neither. Skipped episodes do not count. A season without a catalog, or a completed one that records no watches, gives its watched episodes as one viewing on the day the season finished, at the series' usual running time. Episodes watched on an unknown date of a season that has a finish date are likewise given together as one viewing on that day; without a finish date each keeps a null date.
 */
export function seasonEpisodeViewings(input: SeasonTimeInput): SeasonEpisodeViewing[] {
  const { episodes, watches, skipped } = input;
  const usual = episodes === null ? null : (averageRuntime(episodes) ?? input.seriesRuntime);
  const viewings: SeasonEpisodeViewing[] = [];
  let recorded = 0;
  const undated: { episodes: number; minutes: number | null } = { episodes: 0, minutes: null };
  for (const episode of episodes ?? []) {
    const stored = watches[episode.key];
    if (stored === undefined || skipped.has(episode.key)) continue;
    recorded += 1;
    const minutes = episode.runtime !== null && episode.runtime > 0 ? episode.runtime : usual;
    if (stored.length === 0) {
      if (input.finishedAt === null) {
        viewings.push({ key: episode.key, date: null, episodes: 1, minutes });
      } else {
        undated.episodes += 1;
        if (minutes !== null) undated.minutes = (undated.minutes ?? 0) + minutes;
      }
    }
    for (const viewing of stored) {
      viewings.push({ key: episode.key, date: viewing.finishedAt, episodes: 1, minutes });
    }
  }
  if (undated.episodes > 0) {
    viewings.push({
      key: null,
      date: input.finishedAt,
      episodes: undated.episodes,
      minutes: undated.minutes,
    });
  }
  if (recorded === 0 && input.watchedCount > 0) {
    const minutes = usual ?? input.seriesRuntime;
    viewings.push({
      key: null,
      date: input.finishedAt,
      episodes: input.watchedCount,
      minutes: minutes === null ? null : minutes * input.watchedCount,
    });
  }
  return viewings;
}
