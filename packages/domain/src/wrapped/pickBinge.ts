import type { SeasonEpisodes } from '../SeasonEpisodes.js';
import { dayNumber } from './dayNumber.js';
import type { WrappedBinge } from './WrappedBinge.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedSeasonRun } from './WrappedSeasonRun.js';

function airedBefore(catalog: SeasonEpisodes | undefined, start: string): boolean {
  if (catalog === undefined || catalog.episodes.length === 0) return false;
  return catalog.episodes.every((episode) => episode.airDate !== null && episode.airDate <= start);
}

function binge(run: WrappedSeasonRun, reason: WrappedBinge['reason']): WrappedBinge {
  const days = run.start === null ? null : dayNumber(run.end) - dayNumber(run.start) + 1;
  const episodes = reason === 'pace' ? run.pacedEpisodes : run.episodes;
  return {
    item: run.item,
    reason,
    episodes,
    start: run.start,
    end: run.end,
    days,
    perDay: days === null || days <= 0 ? null : Math.round((episodes / days) * 100) / 100,
  };
}

/**
 * The season of the year: the most episodes per day (counting only episodes with their own date when the season has any) among the seasons with enough episodes in the period that had fully aired before their first viewing in it (which takes a catalog with every air date), and without any, the season with the most episodes.
 */
export function pickBinge(
  runs: readonly WrappedSeasonRun[],
  catalogs: ReadonlyMap<number, SeasonEpisodes>,
): WrappedBinge | null {
  const paced = runs
    .filter(
      (run) =>
        run.start !== null &&
        run.pacedEpisodes >= WRAPPED_LIMITS.seasonEpisodes &&
        airedBefore(catalogs.get(run.season.id), run.start),
    )
    .map((run) => binge(run, 'pace'))
    .sort((a, b) => b.perDay! - a.perDay! || b.episodes - a.episodes || a.end.localeCompare(b.end));
  if (paced.length > 0) return paced[0]!;
  const most = [...runs].sort((a, b) => b.episodes - a.episodes || a.end.localeCompare(b.end))[0];
  return most === undefined ? null : binge(most, 'episodes');
}
