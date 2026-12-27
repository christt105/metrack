import { calendarThings } from './calendarThings.js';
import { collectWrappedFacts } from './collectWrappedFacts.js';
import { datedCount } from './datedCount.js';
import { datedInPeriod } from './datedInPeriod.js';
import { gamePeriodMinutes } from './gamePeriodMinutes.js';
import { mostEpisodes } from './mostEpisodes.js';
import { playedGames } from './playedGames.js';
import { reviewedIn } from './reviewedIn.js';
import { seasonRuns } from './seasonRuns.js';
import { wrappedBest } from './wrappedBest.js';
import { pickBinge } from './pickBinge.js';
import { bookCard } from './bookCard.js';
import { buildCalendar } from './buildCalendar.js';
import { wrappedCovers } from './wrappedCovers.js';
import { gameCards } from './gameCards.js';
import { wrappedGenres } from './wrappedGenres.js';
import type { WrappedInput } from './WrappedInput.js';
import { pickKeptUp } from './pickKeptUp.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import { movieCard } from './movieCard.js';
import type { WrappedOptions } from './WrappedOptions.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import { wrappedPeriodOf } from './wrappedPeriodOf.js';
import type { WrappedSummary } from './WrappedSummary.js';
import { periodTime } from './periodTime.js';
import { periodTotals } from './periodTotals.js';

/**
 * One user's summary of a period, from their whole library. Pure: the same input always gives the same summary. With `publicOnly` it only reads what the public pages show.
 */
export function computeWrapped(
  input: WrappedInput,
  period: WrappedPeriod,
  options: WrappedOptions = {},
): WrappedSummary {
  const facts = collectWrappedFacts(input, options);
  const things = calendarThings(facts, period);
  const perGame = gamePeriodMinutes(facts.gameTimes, period);
  const played = playedGames(facts, period, perGame);
  const runs = seasonRuns(facts, period);
  const dated = datedCount(things, played);
  const best = wrappedBest(facts, period, played);
  const binge = pickBinge(runs, facts.catalogs);
  const games = gameCards(facts, period, played, perGame !== null);
  const reviews = reviewedIn(facts, period);
  const longest = [...reviews].sort((a, b) => b.length - a.length)[0] ?? null;
  const previousPeriod = wrappedPeriodOf(period.year - 1);
  return {
    year: period.year,
    start: period.start,
    end: period.end,
    inProgress: false,
    thin: dated < WRAPPED_LIMITS.thinYear,
    datedCount: dated,
    undatedCount: facts.undated,
    totals: periodTotals(facts, period),
    time: periodTime(facts, period),
    calendar: buildCalendar(things, period),
    genres: wrappedGenres(facts, period),
    series: {
      binge,
      keptUp: pickKeptUp(runs, facts.catalogs),
      mostEpisodes: mostEpisodes(runs, facts.seriesById),
    },
    best,
    movies: movieCard(facts, period),
    games,
    books: bookCard(facts, period),
    writing: { reviews: reviews.length, longest },
    first: things[0] ?? null,
    last: things.at(-1) ?? null,
    previous:
      datedInPeriod(facts, previousPeriod) === 0
        ? null
        : {
            year: previousPeriod.year,
            totals: periodTotals(facts, previousPeriod),
            minutes: periodTime(facts, previousPeriod).minutes,
          },
    covers: wrappedCovers([
      ...best.flatMap((list) => list.items.map((entry) => entry.item)),
      binge?.item,
      games.gameOfYear?.item,
      ...things.map((thing) => thing.item),
    ]),
  };
}
