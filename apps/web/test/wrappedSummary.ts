import type { WrappedItem, WrappedSummary } from '@metrack/domain';

export const item = (id: number, patch: Partial<WrappedItem> = {}): WrappedItem => ({
  kind: 'movie',
  id,
  title: `Item ${id}`,
  seriesId: null,
  seasonNumber: null,
  seasonTitle: null,
  cover: null,
  banner: null,
  rating: null,
  ...patch,
});

const TOTALS = {
  movies: 31,
  episodes: 168,
  seasonsFinished: 26,
  gamesFinished: 2,
  books: 0,
  reviews: 38,
  rewatches: 1,
};

export function wrappedSummary(patch: Partial<WrappedSummary> = {}): WrappedSummary {
  return {
    year: 2026,
    start: '2026-01-01',
    end: '2026-12-31',
    inProgress: false,
    thin: false,
    datedCount: 120,
    undatedCount: 4,
    totals: TOTALS,
    time: {
      minutes: 5460,
      movies: { minutes: 3420, missingRuntime: 0 },
      episodes: { minutes: 2040, missingRuntime: 3 },
      books: 0,
      games: null,
    },
    calendar: {
      activeDays: 78,
      days: 365,
      months: [
        { month: '2025-12', count: 4 },
        { month: '2026-01', count: 23 },
        { month: '2026-02', count: 8 },
      ],
      bestMonth: { month: '2026-01', count: 23 },
      recordDay: { date: '2026-01-18', count: 5 },
      weekdays: [1, 2, 3, 4, 5, 30, 6],
      favouriteWeekday: 5,
      streak: { days: 5, start: '2026-11-14', end: '2026-11-18' },
    },
    genres: [{ key: 'drama', name: 'Drama', count: 50 }],
    series: { binge: null, keptUp: null, mostEpisodes: [] },
    best: [],
    movies: { first: null, last: null, longest: null, director: null, rewatched: [] },
    games: {
      playedCount: 0,
      played: [],
      started: 0,
      finished: [],
      achievements: 0,
      perfect: [],
      hours: { periodMinutes: null, lifetimeMinutes: null },
      gameOfYear: null,
      genres: [],
      platforms: [],
    },
    books: { count: 0, pages: 0, missingPages: 0, items: [] },
    writing: { reviews: 38, longest: null },
    first: null,
    last: null,
    previous: null,
    covers: [item(1, { cover: '/api/images/aaa' })],
    ...patch,
  };
}
