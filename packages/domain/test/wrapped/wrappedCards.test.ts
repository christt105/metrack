import { describe, expect, it } from 'vitest';
import { wrappedCards } from '../../src/index.js';
import type { WrappedItem, WrappedSummary } from '../../src/index.js';

const item = (id: number, kind: WrappedItem['kind'] = 'movie'): WrappedItem => ({
  kind,
  id,
  title: `Item ${id}`,
  seriesId: null,
  seasonNumber: null,
  seasonTitle: null,
  cover: `/api/images/${id}`,
  banner: null,
  rating: null,
});

const ZERO_TOTALS = {
  movies: 0,
  episodes: 0,
  seasonsFinished: 0,
  gamesFinished: 0,
  books: 0,
  reviews: 0,
  rewatches: 0,
};

function summary(patch: Partial<WrappedSummary> = {}): WrappedSummary {
  return {
    year: 2026,
    start: '2026-01-01',
    end: '2026-12-31',
    inProgress: false,
    thin: false,
    datedCount: 20,
    undatedCount: 0,
    totals: ZERO_TOTALS,
    time: {
      minutes: 0,
      movies: { minutes: 0, missingRuntime: 0 },
      episodes: { minutes: 0, missingRuntime: 0 },
      books: 0,
      games: null,
    },
    calendar: {
      activeDays: 0,
      days: 365,
      months: [],
      bestMonth: null,
      recordDay: null,
      weekdays: [0, 0, 0, 0, 0, 0, 0],
      favouriteWeekday: null,
      streak: null,
    },
    genres: [],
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
    writing: { reviews: 0, longest: null },
    first: null,
    last: null,
    previous: null,
    covers: [],
    ...patch,
  };
}

const kinds = (cards: ReturnType<typeof wrappedCards>) => cards.map((card) => card.kind);

describe('wrappedCards', () => {
  it('keeps only the intro and the closing card when there is no data', () => {
    expect(kinds(wrappedCards(summary()))).toEqual(['intro', 'closing']);
  });

  it('turns a thin year into the intro, one compact card and the closing card', () => {
    const cards = wrappedCards(
      summary({
        thin: true,
        totals: { ...ZERO_TOTALS, books: 1 },
        books: { count: 1, pages: 100, missingPages: 0, items: [] },
        genres: [{ key: 'drama', name: 'Drama', count: 1 }],
      }),
    );
    expect(kinds(cards)).toEqual(['intro', 'thin', 'closing']);
    expect(cards[1]).toMatchObject({ kind: 'thin', totals: { books: 1 } });
  });

  it('orders the cards and adds one best-of card per list', () => {
    const dated = (id: number) => ({ item: item(id), date: '2026-02-01' });
    const cards = wrappedCards(
      summary({
        totals: { ...ZERO_TOTALS, movies: 4, reviews: 1 },
        time: {
          minutes: 600,
          movies: { minutes: 600, missingRuntime: 1 },
          episodes: { minutes: 0, missingRuntime: 2 },
          books: 0,
          games: null,
        },
        calendar: {
          activeDays: 10,
          days: 365,
          months: [{ month: '2026-01', count: 4 }],
          bestMonth: { month: '2026-01', count: 4 },
          recordDay: { date: '2026-01-18', count: 3 },
          weekdays: [0, 0, 0, 0, 0, 4, 0],
          favouriteWeekday: 5,
          streak: { days: 2, start: '2026-01-17', end: '2026-01-18' },
        },
        genres: Array.from({ length: 8 }, (_, index) => ({
          key: `g${index}`,
          name: `G${index}`,
          count: 8 - index,
        })),
        best: [
          { category: 'movie', rating: 7, total: 3, items: [dated(1)] },
          { category: 'mixed', rating: 6, total: 2, items: [dated(2)] },
        ],
        movies: { first: dated(1), last: dated(4), longest: null, director: null, rewatched: [] },
        writing: { reviews: 1, longest: { item: item(1), length: 300, excerpt: 'Start' } },
        previous: { year: 2025, totals: ZERO_TOTALS, minutes: 10 },
        undatedCount: 3,
      }),
    );
    expect(kinds(cards)).toEqual([
      'intro',
      'time',
      'totals',
      'month',
      'habits',
      'genres',
      'best',
      'best',
      'movies',
      'writing',
      'comparison',
      'closing',
    ]);
    expect(cards.find((card) => card.kind === 'time')).toMatchObject({ missingRuntime: 3 });
    const genres = cards.find((card) => card.kind === 'genres');
    expect(genres && genres.kind === 'genres' ? genres.genres : []).toHaveLength(5);
    expect(cards.at(-1)).toMatchObject({ kind: 'closing', undatedCount: 3 });
  });

  it('shows the game cards each only when they have data', () => {
    const base = summary().games;
    const played = {
      item: item(9, 'videogame'),
      periodMinutes: null,
      lifetimeMinutes: 600,
      lastPlayedAt: null,
    };
    const cards = wrappedCards(
      summary({
        games: {
          ...base,
          playedCount: 1,
          played: [played],
          hours: { periodMinutes: null, lifetimeMinutes: 600 },
          gameOfYear: { item: item(9, 'videogame'), reason: 'lifetimeHours', minutes: 600 },
          achievements: 12,
          genres: [{ name: 'RPG', count: 1 }],
        },
      }),
    );
    expect(kinds(cards)).toEqual([
      'intro',
      'gameOfYear',
      'gamesPlayed',
      'gameAchievements',
      'gameTaste',
      'closing',
    ]);
  });

  it('labels game hours as lifetime when the period has none, and only then', () => {
    const withTime = (periodMinutes: number | null) =>
      wrappedCards(
        summary({
          time: {
            minutes: 60,
            movies: { minutes: 60, missingRuntime: 0 },
            episodes: { minutes: 0, missingRuntime: 0 },
            books: 0,
            games: periodMinutes,
          },
          games: {
            ...summary().games,
            hours: { periodMinutes, lifetimeMinutes: 5000 },
          },
        }),
      ).find((card) => card.kind === 'time');
    expect(withTime(null)).toMatchObject({ games: null, lifetimeGames: 5000 });
    expect(withTime(120)).toMatchObject({ games: 120, lifetimeGames: null });
  });

  it('skips the writing card without a longest review and the comparison without a previous period', () => {
    const cards = wrappedCards(summary({ writing: { reviews: 2, longest: null } }));
    expect(kinds(cards)).toEqual(['intro', 'closing']);
  });
});
