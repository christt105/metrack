import type { SeasonEpisodes } from '../SeasonEpisodes.js';
import { dayNumber } from './dayNumber.js';
import type { WrappedKeptUp } from './WrappedKeptUp.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedSeasonRun } from './WrappedSeasonRun.js';

function airing(catalog: SeasonEpisodes | undefined, start: string): boolean {
  return (catalog?.episodes ?? []).some(
    (episode) => episode.airDate === null || episode.airDate > start,
  );
}

/**
 * The airing season followed most closely: among the seasons still airing at their first viewing in the period, the one with the smallest mean of days between each episode's air date and its first viewing in the period, over at least a few episodes with an air date.
 */
export function pickKeptUp(
  runs: readonly WrappedSeasonRun[],
  catalogs: ReadonlyMap<number, SeasonEpisodes>,
): WrappedKeptUp | null {
  const candidates: WrappedKeptUp[] = [];
  for (const run of runs) {
    if (run.start === null || !airing(catalogs.get(run.season.id), run.start)) continue;
    const first = new Map<string, { date: string; airDate: string }>();
    for (const viewing of run.viewings) {
      if (viewing.key === null || viewing.airDate === null) continue;
      const day = viewing.date.slice(0, 10);
      const known = first.get(viewing.key);
      if (known === undefined || day < known.date) {
        first.set(viewing.key, { date: day, airDate: viewing.airDate });
      }
    }
    if (first.size < WRAPPED_LIMITS.seasonEpisodes) continue;
    const gaps = [...first.values()].map(({ date, airDate }) =>
      Math.max(0, dayNumber(date) - dayNumber(airDate)),
    );
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    candidates.push({
      item: run.item,
      episodes: first.size,
      meanDays: Math.round(mean * 10) / 10,
    });
  }
  return candidates.sort((a, b) => a.meanDays - b.meanDays || b.episodes - a.episodes)[0] ?? null;
}
