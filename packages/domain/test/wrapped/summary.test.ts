import { describe, expect, it } from 'vitest';
import { computeWrapped, wrappedPeriodOf, wrappedYears } from '../../src/index.js';
import { book, catalog, game, library, movie, pass, season, series } from './fixtures.js';

const period = wrappedPeriodOf(2026);

function ownerLike() {
  return library({
    movies: [
      movie(1, {
        title: 'Spider-Man',
        director: 'Sam Raimi',
        runtime: 121,
        finishedAt: '2026-01-17',
        rating: 7,
        genres: ['Acción', 'Ciencia ficción'],
        review: 'Great.',
      }),
      movie(2, {
        title: 'Spider-Man 2',
        director: 'Sam Raimi',
        runtime: 127,
        finishedAt: '2026-01-18',
        rating: 7,
        genres: ['Acción', 'Aventura', 'Ciencia ficción'],
      }),
      movie(3, {
        title: 'Drag Me to Hell',
        director: 'Sam Raimi',
        runtime: 99,
        finishedAt: '2024-10-31',
        rewatches: [pass('2026-10-31')],
        rating: 5,
        genres: ['Terror'],
      }),
      movie(4, {
        title: 'Reze',
        runtime: 100,
        finishedAt: '2025-12-20',
        rating: 7,
        genres: ['Animación'],
      }),
      movie(5, { title: 'Undated', finishedAt: null, rating: 6 }),
      movie(6, { title: 'Last year', finishedAt: '2025-03-01', rating: 4 }),
    ],
    series: [
      series(10, {
        title: 'Frieren',
        genres: ['Animación', 'Sci-Fi & Fantasy', 'Action & Adventure'],
      }),
      series(20, { title: 'From', genres: ['Misterio', 'Sci-Fi & Fantasy'], episodeRuntime: 50 }),
      series(30, { title: 'Cowboy Bebop', genres: ['Animación', 'Action & Adventure'] }),
    ],
    seasons: [
      season(100, 10, { number: 2, startedAt: '2026-01-16', finishedAt: '2026-03-27', rating: 7 }),
      season(200, 20, { finishedAt: '2026-11-15', startedAt: '2026-11-14', watchedCount: 10 }),
      season(300, 30, {
        finishedAt: '2026-05-01',
        watchedCount: 26,
        review: 'A long review of Bebop.',
      }),
    ],
    seasonEpisodes: [catalog(100, 10, '2026-01-16', 24)],
    episodeWatches: [
      {
        seriesId: 10,
        watched: Object.fromEntries(
          Array.from({ length: 10 }, (_, index) => [
            `s2e${index + 1}`,
            [
              pass(
                new Date(Date.parse('2026-01-16T00:00:00Z') + index * 7 * 86_400_000)
                  .toISOString()
                  .slice(0, 10),
              ),
            ],
          ]),
        ),
        skipped: [],
      },
    ],
    videogames: [
      game(1, {
        title: 'Cobblemon',
        status: 'completed',
        startedAt: '2026-02-01',
        finishedAt: '2026-04-01',
        rating: 7,
        platforms: ['PC'],
      }),
      game(2, { title: 'Untouched', timeSpentMinutes: 100 }),
    ],
    books: [book(1, { finishedAt: null, status: 'planned' })],
  });
}

describe('computeWrapped summary', () => {
  it('gives the headline numbers of a library shaped like a real one', () => {
    const summary = computeWrapped(ownerLike(), period);
    expect(summary).toMatchObject({ year: 2026, start: '2025-12-01', end: '2026-11-30' });
    expect(summary.totals).toEqual({
      movies: 4,
      episodes: 46,
      seasonsFinished: 3,
      gamesFinished: 1,
      books: 0,
      reviews: 2,
      rewatches: 1,
    });
    expect(summary.time.movies.minutes).toBe(121 + 127 + 99 + 100);
    expect(summary.time.episodes).toEqual({ minutes: 240 + 500, missingRuntime: 26 });
    expect(summary.undatedCount).toBe(1);
    expect(summary.datedCount).toBe(4 + 10 + 2 + 1);
    expect(summary.thin).toBe(false);
    expect(summary.movies.director).toEqual({ name: 'Sam Raimi', count: 3 });
    expect(summary.series.binge).toMatchObject({ item: { id: 300 }, reason: 'episodes' });
    expect(summary.series.keptUp).toMatchObject({ item: { id: 100 }, meanDays: 0 });
    expect(summary.genres).toEqual([
      { key: 'action-adventure', name: 'Acción', count: 4 },
      { key: 'sci-fi-fantasy', name: 'Ciencia ficción', count: 4 },
      { key: 'animacion', name: 'Animación', count: 3 },
      { key: 'misterio', name: 'Misterio', count: 1 },
      { key: 'terror', name: 'Terror', count: 1 },
    ]);
    expect(summary.best.map((list) => [list.category, list.rating, list.total])).toEqual([
      ['movie', 7, 3],
      ['mixed', 7, 2],
    ]);
    expect(summary.writing.longest).toMatchObject({ item: { id: 300 } });
    expect(summary.previous).toMatchObject({ year: 2025, totals: { movies: 1 } });
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
  });

  it('is empty and thin for a year without dated things', () => {
    const summary = computeWrapped(ownerLike(), wrappedPeriodOf(2020));
    expect(summary.datedCount).toBe(0);
    expect(summary.thin).toBe(true);
    expect(summary.totals).toEqual({
      movies: 0,
      episodes: 0,
      seasonsFinished: 0,
      gamesFinished: 0,
      books: 0,
      reviews: 0,
      rewatches: 0,
    });
    expect(summary.calendar).toMatchObject({
      activeDays: 0,
      bestMonth: null,
      recordDay: null,
      favouriteWeekday: null,
      streak: null,
    });
    expect(summary.first).toBeNull();
    expect(summary.previous).toBeNull();
    expect(summary.best).toEqual([]);
    expect(summary.covers).toEqual([]);
    expect(summary.games.gameOfYear).toBeNull();
  });

  it('leaves out what is pending review for the public variant only', () => {
    const input = library({
      movies: [
        movie(1, { finishedAt: '2026-01-01' }),
        movie(2, { finishedAt: '2026-01-02', pendingReview: true }),
      ],
    });
    expect(computeWrapped(input, period).totals.movies).toBe(2);
    expect(computeWrapped(input, period, { publicOnly: true }).totals.movies).toBe(1);
  });
});

describe('wrappedYears', () => {
  it('lists the ready years with dated things, newest first', () => {
    expect(wrappedYears(ownerLike(), '2026-12-01')).toEqual([2026, 2025, 2024]);
    expect(wrappedYears(ownerLike(), '2026-11-30')).toEqual([2025, 2024]);
    expect(wrappedYears(library(), '2026-12-01')).toEqual([]);
  });

  it('counts a game played in the year', () => {
    const input = library({ videogames: [game(1, { lastPlayedAt: '2023-05-01T00:00:00Z' })] });
    expect(wrappedYears(input, '2026-12-06')).toEqual([2023]);
  });
});
