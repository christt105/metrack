import { collectWrappedFacts } from './collectWrappedFacts.js';
import { datedInPeriod } from './datedInPeriod.js';
import { isWrappedAvailable } from './isWrappedAvailable.js';
import type { WrappedInput } from './WrappedInput.js';
import type { WrappedOptions } from './WrappedOptions.js';
import { wrappedPeriodOf } from './wrappedPeriodOf.js';
import { wrappedYearOfDate } from './wrappedYearOfDate.js';

/** The years whose summary is ready on `today` and has at least one dated thing, newest first. */
export function wrappedYears(
  input: WrappedInput,
  today: string,
  options: WrappedOptions = {},
): number[] {
  const facts = collectWrappedFacts(input, options);
  const dates = [
    ...[...facts.movies, ...facts.seasons, ...facts.games, ...facts.books].flatMap((pass) => [
      pass.startedAt,
      pass.finishedAt,
    ]),
    ...facts.episodes.map((viewing) => viewing.date),
    ...facts.videogames.flatMap((game) => [game.lastPlayedAt, ...(game.achievementUnlocks ?? [])]),
    ...facts.playtime.map((snapshot) => `${snapshot.month}-01`),
  ];
  const candidates = new Set<number>();
  for (const date of dates) {
    const year = wrappedYearOfDate(date);
    if (year !== null) candidates.add(Number(year));
  }
  for (const time of facts.gameTimes.values()) {
    for (const year of Object.keys(time?.byYear ?? {})) candidates.add(Number(year));
  }
  return [...candidates]
    .filter((year) => isWrappedAvailable(year, today))
    .filter((year) => datedInPeriod(facts, wrappedPeriodOf(year)) > 0)
    .sort((a, b) => b - a);
}
