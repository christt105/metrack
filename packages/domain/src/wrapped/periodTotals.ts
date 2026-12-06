import { finishedIn } from './finishedIn.js';
import { inPeriod } from './inPeriod.js';
import { reviewedIn } from './reviewedIn.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedTotals } from './WrappedTotals.js';

/** The headline counts of a period. */
export function periodTotals(facts: WrappedFacts, period: WrappedPeriod): WrappedTotals {
  const movies = finishedIn(facts.movies, period);
  const seasons = finishedIn(facts.seasons, period);
  const games = finishedIn(facts.games, period);
  const books = finishedIn(facts.books, period);
  return {
    movies: movies.length,
    episodes: facts.episodes
      .filter((viewing) => inPeriod(viewing.date, period))
      .reduce((sum, viewing) => sum + viewing.episodes, 0),
    seasonsFinished: seasons.length,
    gamesFinished: games.length,
    books: books.length,
    reviews: reviewedIn(facts, period).length,
    rewatches: [...movies, ...seasons, ...games, ...books].filter((pass) => pass.rewatch).length,
  };
}
