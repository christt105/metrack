import { finishedIn } from './finishedIn.js';
import { inPeriod } from './inPeriod.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedThing } from './WrappedThing.js';

/**
 * The things on the calendar of a period, in date order: movie viewings, dated viewings of catalog episodes, finished season passes of the seasons without such a viewing in the period (one each, on the finish day), and finished game and book passes.
 */
export function calendarThings(facts: WrappedFacts, period: WrappedPeriod): WrappedThing[] {
  const episodes = facts.episodes.filter(
    (viewing) => viewing.key !== null && inPeriod(viewing.date, period),
  );
  const withEpisodes = new Set(episodes.map((viewing) => viewing.season.id));
  const things: WrappedThing[] = [
    ...finishedIn(facts.movies, period).map((pass) => ({ date: pass.finishedAt, item: pass.item })),
    ...episodes.map((viewing) => ({ date: viewing.date.slice(0, 10), item: viewing.item })),
    ...finishedIn(facts.seasons, period)
      .filter((pass) => !withEpisodes.has(pass.source.id))
      .map((pass) => ({ date: pass.finishedAt, item: pass.item })),
    ...finishedIn(facts.games, period).map((pass) => ({ date: pass.finishedAt, item: pass.item })),
    ...finishedIn(facts.books, period).map((pass) => ({ date: pass.finishedAt, item: pass.item })),
  ];
  return things.sort((a, b) => a.date.localeCompare(b.date));
}
