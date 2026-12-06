import type { WrappedItem, WrappedSummary } from '@metrack/domain';

export const HASH_BANNER = 'c'.repeat(64);
export const HASH_COVER = 'd'.repeat(64);

export function wrappedItem(
  id: number,
  kind: WrappedItem['kind'] = 'movie',
  overrides: Partial<WrappedItem> = {},
): WrappedItem {
  return {
    kind,
    id,
    title: `Item ${id}`,
    seriesId: null,
    seasonNumber: null,
    seasonTitle: null,
    cover: `/api/images/${HASH_COVER}`,
    banner: null,
    rating: null,
    ...overrides,
  };
}

const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  month: `${index < 1 ? 2025 : 2026}-${String(((index + 11) % 12) + 1).padStart(2, '0')}`,
  count: index + 1,
}));

/** A summary with data for every card kind. */
export function fullSummary(): WrappedSummary {
  const season = wrappedItem(7, 'season', {
    title: 'Marathon Show',
    seasonNumber: 2,
    banner: `/api/images/${HASH_BANNER}`,
    rating: 7,
  });
  const game = wrappedItem(30, 'videogame', { title: 'Big Game', rating: 6 });
  const dated = (item: WrappedItem, date = '2026-03-05') => ({ item, date });
  return {
    year: 2026,
    start: '2025-12-01',
    end: '2026-11-30',
    thin: false,
    datedCount: 40,
    undatedCount: 3,
    totals: {
      movies: 12,
      episodes: 80,
      seasonsFinished: 5,
      gamesFinished: 2,
      books: 1,
      reviews: 4,
      rewatches: 1,
    },
    time: {
      minutes: 6000,
      movies: { minutes: 1500, missingRuntime: 1 },
      episodes: { minutes: 4000, missingRuntime: 2 },
      books: 300,
      games: null,
    },
    calendar: {
      activeDays: 60,
      days: 365,
      months: MONTHS,
      bestMonth: MONTHS[11]!,
      recordDay: { date: '2026-01-18', count: 5 },
      weekdays: [1, 2, 3, 4, 5, 9, 1],
      favouriteWeekday: 5,
      streak: { days: 5, start: '2026-11-14', end: '2026-11-18' },
    },
    genres: [
      { key: 'drama', name: 'Drama', count: 9 },
      { key: 'scifi', name: 'Science Fiction', count: 4 },
    ],
    series: {
      binge: {
        item: season,
        reason: 'pace',
        episodes: 20,
        start: '2026-02-01',
        end: '2026-02-05',
        days: 5,
        perDay: 4,
      },
      keptUp: {
        item: wrappedItem(8, 'season', { title: 'Weekly Show' }),
        episodes: 10,
        meanDays: 1.5,
      },
      mostEpisodes: [{ item: season, episodes: 22 }],
    },
    best: [
      {
        category: 'movie',
        rating: 7,
        total: 2,
        items: [
          dated(wrappedItem(1, 'movie', { rating: 7 })),
          dated(wrappedItem(2, 'movie', { rating: 7 })),
        ],
      },
    ],
    movies: {
      first: dated(wrappedItem(1)),
      last: dated(wrappedItem(2), '2026-10-01'),
      longest: { item: wrappedItem(3), minutes: 190 },
      director: { name: 'Sam Raimi', count: 3 },
      rewatched: [dated(wrappedItem(4))],
    },
    games: {
      playedCount: 3,
      played: [
        { item: game, periodMinutes: 600, lifetimeMinutes: 1200, lastPlayedAt: '2026-06-01' },
      ],
      started: 1,
      finished: [dated(game)],
      achievements: 12,
      perfect: [dated(game)],
      hours: { periodMinutes: 600, lifetimeMinutes: 1200 },
      gameOfYear: { item: game, reason: 'periodHours', minutes: 600 },
      genres: [{ name: 'RPG', count: 2 }],
      platforms: [{ name: 'PC', count: 3 }],
    },
    books: {
      count: 1,
      pages: 320,
      missingPages: 0,
      items: [dated(wrappedItem(40, 'book', { title: 'Novel' }), '2026-04-04')],
    },
    writing: {
      reviews: 4,
      longest: { item: wrappedItem(1), length: 900, excerpt: 'The start of the longest review…' },
    },
    first: dated(wrappedItem(1)),
    last: dated(wrappedItem(2), '2026-10-01'),
    previous: {
      year: 2025,
      totals: {
        movies: 5,
        episodes: 90,
        seasonsFinished: 5,
        gamesFinished: 0,
        books: 0,
        reviews: 0,
        rewatches: 0,
      },
      minutes: 7000,
    },
    covers: [wrappedItem(1), wrappedItem(2), season],
  };
}
