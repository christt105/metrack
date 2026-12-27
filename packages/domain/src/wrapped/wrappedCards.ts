import type { WrappedCard } from './cards/WrappedCard.js';
import type { WrappedSummary } from './WrappedSummary.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';

const PLAYED_SHOWN = 5;

/**
 * The cards a summary shows and their order. Every card is skipped when it has no data; a thin year gets the intro, one compact card and the closing card. The result is plain data, so every surface that tells the summary renders the same set.
 */
export function wrappedCards(summary: WrappedSummary): WrappedCard[] {
  const { totals, time, calendar, games } = summary;
  const intro: WrappedCard = {
    kind: 'intro',
    year: summary.year,
    start: summary.start,
    end: summary.end,
    inProgress: summary.inProgress,
    activeDays: calendar.activeDays,
  };
  const closing: WrappedCard = {
    kind: 'closing',
    year: summary.year,
    covers: summary.covers,
    totals,
    minutes: time.minutes,
    undatedCount: summary.undatedCount,
  };
  if (summary.thin) {
    return [
      intro,
      {
        kind: 'thin',
        totals,
        minutes: time.minutes,
        playedCount: games.playedCount,
        first: summary.first,
        last: summary.last,
      },
      closing,
    ];
  }

  const cards: WrappedCard[] = [intro];
  const lifetimeGames = games.hours.lifetimeMinutes;
  if (time.minutes > 0) {
    cards.push({
      kind: 'time',
      minutes: time.minutes,
      movies: time.movies,
      episodes: time.episodes,
      books: time.books,
      games: time.games,
      lifetimeGames: time.games === null ? lifetimeGames : null,
      missingRuntime: time.movies.missingRuntime + time.episodes.missingRuntime,
    });
  }
  if (Object.values(totals).some((count) => count > 0)) {
    cards.push({
      kind: 'totals',
      totals,
      mostEpisodes: summary.series.mostEpisodes[0] ?? null,
    });
  }
  if (calendar.bestMonth) {
    cards.push({
      kind: 'month',
      months: calendar.months,
      best: calendar.bestMonth,
      recordDay: calendar.recordDay,
    });
  }
  if (calendar.favouriteWeekday !== null || calendar.streak) {
    cards.push({
      kind: 'habits',
      weekdays: calendar.weekdays,
      favouriteWeekday: calendar.favouriteWeekday,
      streak: calendar.streak,
      activeDays: calendar.activeDays,
      days: calendar.days,
    });
  }
  if (summary.genres.length > 0) {
    cards.push({ kind: 'genres', genres: summary.genres.slice(0, WRAPPED_LIMITS.topEntries) });
  }
  if (summary.series.binge) cards.push({ kind: 'binge', binge: summary.series.binge });
  if (summary.series.keptUp) cards.push({ kind: 'keptUp', keptUp: summary.series.keptUp });
  for (const list of summary.best) {
    if (list.items.length > 0) cards.push({ kind: 'best', list });
  }
  const movies = summary.movies;
  if (movies.first || movies.longest || movies.director || movies.rewatched.length > 0) {
    cards.push({ kind: 'movies', count: totals.movies, movies });
  }
  if (games.gameOfYear) cards.push({ kind: 'gameOfYear', game: games.gameOfYear });
  if (games.playedCount > 0 || games.started > 0 || games.finished.length > 0) {
    cards.push({
      kind: 'gamesPlayed',
      playedCount: games.playedCount,
      played: games.played.slice(0, PLAYED_SHOWN),
      started: games.started,
      finished: games.finished,
      hours: games.hours,
    });
  }
  if (games.achievements > 0 || games.perfect.length > 0) {
    cards.push({
      kind: 'gameAchievements',
      achievements: games.achievements,
      perfect: games.perfect,
    });
  }
  if (games.genres.length > 0 || games.platforms.length > 0) {
    cards.push({
      kind: 'gameTaste',
      genres: games.genres.slice(0, WRAPPED_LIMITS.topEntries),
      platforms: games.platforms.slice(0, WRAPPED_LIMITS.topEntries),
    });
  }
  if (summary.books.count > 0) cards.push({ kind: 'books', books: summary.books });
  if (summary.writing.longest) {
    cards.push({
      kind: 'writing',
      reviews: summary.writing.reviews,
      longest: summary.writing.longest,
    });
  }
  if (summary.previous) {
    cards.push({
      kind: 'comparison',
      year: summary.year,
      totals,
      minutes: time.minutes,
      previous: summary.previous,
    });
  }
  cards.push(closing);
  return cards;
}
