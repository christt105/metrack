import { inPeriod } from './inPeriod.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedSeasonRun } from './WrappedSeasonRun.js';

/** The seasons with episodes in the period. */
export function seasonRuns(facts: WrappedFacts, period: WrappedPeriod): WrappedSeasonRun[] {
  const runs = new Map<number, WrappedSeasonRun>();
  for (const viewing of facts.episodes) {
    if (!inPeriod(viewing.date, period)) continue;
    const day = viewing.date.slice(0, 10);
    const run = runs.get(viewing.season.id);
    if (run === undefined) {
      runs.set(viewing.season.id, {
        season: viewing.season,
        item: viewing.item,
        episodes: viewing.episodes,
        start: viewing.key === null ? null : day,
        end: day,
        viewings: viewing.key === null ? [] : [viewing],
      });
      continue;
    }
    run.episodes += viewing.episodes;
    if (viewing.key === null) continue;
    run.viewings.push(viewing);
    if (run.start === null || day < run.start) run.start = day;
    if (day > run.end) run.end = day;
  }
  for (const run of runs.values()) {
    if (run.viewings.length > 0) continue;
    const pass = facts.seasons.find(
      (entry) => entry.source.id === run.season.id && entry.finishedAt === run.end,
    );
    const start = pass?.startedAt ?? null;
    run.start = start !== null && start <= run.end ? start : null;
  }
  return [...runs.values()];
}
