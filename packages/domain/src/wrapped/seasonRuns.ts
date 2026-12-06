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
    let run = runs.get(viewing.season.id);
    if (run === undefined) {
      run = {
        season: viewing.season,
        item: viewing.item,
        episodes: 0,
        pacedEpisodes: 0,
        start: null,
        end: day,
        viewings: [],
      };
      runs.set(viewing.season.id, run);
    }
    run.episodes += viewing.episodes;
    if (viewing.key === null) {
      if (run.viewings.length === 0 && day > run.end) run.end = day;
      continue;
    }
    if (run.viewings.length === 0) {
      run.start = day;
      run.end = day;
    }
    run.viewings.push(viewing);
    run.pacedEpisodes += viewing.episodes;
    if (run.start === null || day < run.start) run.start = day;
    if (day > run.end) run.end = day;
  }
  for (const run of runs.values()) {
    if (run.viewings.length > 0) continue;
    run.pacedEpisodes = run.episodes;
    const pass = facts.seasons.find(
      (entry) => entry.source.id === run.season.id && entry.finishedAt === run.end,
    );
    const start = pass?.startedAt ?? null;
    run.start = start !== null && start <= run.end ? start : null;
  }
  return [...runs.values()];
}
