import { manualTimeSpent } from '../timeSpent/manualTimeSpent.js';
import { movieTimeSpent } from '../timeSpent/movieTimeSpent.js';
import { seasonTimeSpent } from '../timeSpent/seasonTimeSpent.js';
import { finishedIn } from './finishedIn.js';
import { gamePeriodMinutes } from './gamePeriodMinutes.js';
import { inPeriod } from './inPeriod.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedTime } from './WrappedTime.js';
import { wrappedYearOfDate } from './wrappedYearOfDate.js';

/** The time spent in a period, with the same rules as the time spent of each item, placed by summary year. */
export function periodTime(facts: WrappedFacts, period: WrappedPeriod): WrappedTime {
  const year = String(period.year);
  const sum = (values: readonly (number | undefined)[]): number =>
    values.reduce<number>((total, value) => total + (value ?? 0), 0);
  const movies = sum(
    facts.movieList.map((movie) => movieTimeSpent(movie, wrappedYearOfDate)?.byYear[year]),
  );
  const episodes = sum(
    facts.seasonTimes.map((input) => seasonTimeSpent(input, wrappedYearOfDate)?.byYear[year]),
  );
  const books = sum(
    facts.bookList.map((book) => manualTimeSpent(book, wrappedYearOfDate)?.byYear[year]),
  );
  const perGame = gamePeriodMinutes(facts.playtime, period);
  const games = perGame === null ? null : sum([...perGame.values()]);
  return {
    minutes: movies + episodes + books + (games ?? 0),
    movies: {
      minutes: movies,
      missingRuntime: finishedIn(facts.movies, period).filter(
        (pass) => pass.source.runtime === null || pass.source.runtime <= 0,
      ).length,
    },
    episodes: {
      minutes: episodes,
      missingRuntime: facts.episodes
        .filter((viewing) => viewing.minutes === null && inPeriod(viewing.date, period))
        .reduce((total, viewing) => total + viewing.episodes, 0),
    },
    books,
    games,
  };
}
