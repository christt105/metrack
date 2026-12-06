import { describe, expect, it } from 'vitest';
import { computeWrapped, wrappedPeriodOf } from '../../src/index.js';
import { book, catalog, game, library, movie, pass, season, series } from './fixtures.js';

const period = wrappedPeriodOf(2026);

describe('computeWrapped counts', () => {
  it('counts every dated movie viewing in the period, rewatches apart, and nothing undated', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, {
            finishedAt: '2025-12-01',
            rewatches: [pass('2026-03-01'), pass('2026-12-01')],
          }),
          movie(2, { finishedAt: '2025-11-30' }),
          movie(3, { finishedAt: null }),
          movie(4, { finishedAt: '2026-11-30', runtime: null }),
          movie(5, { status: 'in_progress', finishedAt: null, startedAt: '2026-05-01' }),
        ],
      }),
      period,
    );
    expect(summary.totals.movies).toBe(3);
    expect(summary.totals.rewatches).toBe(1);
    expect(summary.undatedCount).toBe(1);
    expect(summary.time.movies).toEqual({ minutes: 200, missingRuntime: 1 });
    expect(summary.movies.first).toMatchObject({ date: '2025-12-01', item: { id: 1 } });
    expect(summary.movies.last).toMatchObject({ date: '2026-11-30', item: { id: 4 } });
    expect(summary.movies.rewatched).toEqual([
      { item: expect.objectContaining({ id: 1 }), date: '2026-03-01' },
    ]);
  });

  it('finds the longest movie and the director with at least two movies', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, { finishedAt: '2026-01-01', director: 'Sam Raimi', runtime: 121 }),
          movie(2, { finishedAt: '2026-01-02', director: 'Sam Raimi', runtime: 127 }),
          movie(3, { finishedAt: '2026-01-03', director: 'Other', runtime: 180 }),
          movie(4, { finishedAt: '2025-01-03', director: 'Other', runtime: 300 }),
        ],
      }),
      period,
    );
    expect(summary.movies.longest).toMatchObject({ minutes: 180, item: { id: 3 } });
    expect(summary.movies.director).toEqual({ name: 'Sam Raimi', count: 2 });
  });

  it('counts the dated viewings of catalog episodes and their minutes', () => {
    const summary = computeWrapped(
      library({
        series: [series(10)],
        seasons: [season(100, 10, { finishedAt: '2026-01-03', startedAt: '2026-01-01' })],
        seasonEpisodes: [catalog(100, 3, '2020-01-01', 30)],
        episodeWatches: [
          {
            seriesId: 10,
            watched: {
              s1e1: [pass('2026-01-01'), pass('2026-06-01')],
              s1e2: [pass('2026-01-02')],
              s1e3: [],
            },
            skipped: [],
          },
        ],
      }),
      period,
    );
    expect(summary.totals.episodes).toBe(4);
    expect(summary.totals.seasonsFinished).toBe(1);
    expect(summary.time.episodes).toEqual({ minutes: 120, missingRuntime: 0 });
    expect(summary.calendar.activeDays).toBe(3);
    expect(summary.datedCount).toBe(3);
  });

  it('counts the watched episodes of a season without a catalog on its finish day, but once on the calendar', () => {
    const summary = computeWrapped(
      library({
        series: [series(10, { episodeRuntime: 45 })],
        seasons: [season(100, 10, { finishedAt: '2026-02-10', watchedCount: 10 })],
      }),
      period,
    );
    expect(summary.totals.episodes).toBe(10);
    expect(summary.time.episodes).toEqual({ minutes: 450, missingRuntime: 0 });
    expect(summary.calendar.recordDay).toEqual({ date: '2026-02-10', count: 1 });
    expect(summary.datedCount).toBe(1);
  });

  it('flags the episodes without any running time', () => {
    const summary = computeWrapped(
      library({
        series: [series(10)],
        seasons: [season(100, 10, { finishedAt: '2026-02-10', watchedCount: 8 })],
      }),
      period,
    );
    expect(summary.time.episodes).toEqual({ minutes: 0, missingRuntime: 8 });
  });

  it('counts the undated watches of a catalog season on its finish day, but once on the calendar', () => {
    const summary = computeWrapped(
      library({
        series: [series(10)],
        seasons: [season(100, 10, { finishedAt: '2026-04-01', watchedCount: 2 })],
        seasonEpisodes: [catalog(100, 2, '2020-01-01')],
        episodeWatches: [{ seriesId: 10, watched: { s1e1: [], s1e2: [] }, skipped: [] }],
      }),
      period,
    );
    expect(summary.totals.episodes).toBe(2);
    expect(summary.totals.seasonsFinished).toBe(1);
    expect(summary.calendar.activeDays).toBe(1);
  });

  it('counts each season pass finished in the period, the rewatch apart', () => {
    const summary = computeWrapped(
      library({
        series: [series(10)],
        seasons: [
          season(100, 10, {
            finishedAt: '2025-06-01',
            watchedCount: 4,
            rewatches: [pass('2026-03-01', '2026-02-01'), pass('2026-07-01')],
          }),
        ],
      }),
      period,
    );
    expect(summary.totals.seasonsFinished).toBe(2);
    expect(summary.totals.rewatches).toBe(2);
    expect(summary.totals.episodes).toBe(0);
  });

  it('counts finished games and books, pages and typed-in reading time', () => {
    const summary = computeWrapped(
      library({
        videogames: [game(1, { status: 'completed', finishedAt: '2026-05-01' })],
        books: [
          book(1, { finishedAt: '2026-01-10', pageCount: 300, timeSpentMinutes: 600 }),
          book(2, { finishedAt: '2026-02-10' }),
          book(3, { finishedAt: '2024-02-10', pageCount: 100 }),
        ],
      }),
      period,
    );
    expect(summary.totals.gamesFinished).toBe(1);
    expect(summary.totals.books).toBe(2);
    expect(summary.books).toMatchObject({ count: 2, pages: 300, missingPages: 1 });
    expect(summary.time.books).toBe(600);
    expect(summary.time.minutes).toBe(600);
  });

  it('counts the reviews of items finished in the period and finds the longest', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, { finishedAt: '2026-01-01', review: 'Short.' }),
          movie(2, { finishedAt: '2026-01-02', review: 'A much longer review text.' }),
          movie(3, {
            finishedAt: '2025-01-02',
            review: 'Out of the period, and the longest of all.',
          }),
          movie(4, { finishedAt: '2026-01-02', review: '   ' }),
        ],
      }),
      period,
    );
    expect(summary.totals.reviews).toBe(2);
    expect(summary.writing.longest).toMatchObject({ item: { id: 2 }, length: 26 });
  });

  it('gives the longest review a plain text excerpt cut at a word', () => {
    const words = Array.from({ length: 80 }, (_, index) => `word${index}`).join(' ');
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, {
            finishedAt: '2026-01-01',
            review: `# Title\n\n**Bold** ![pic](/api/images/x) [link](https://x.test) ${words}`,
          }),
        ],
      }),
      period,
    );
    const excerpt = summary.writing.longest?.excerpt ?? '';
    expect(excerpt.startsWith('Title Bold link word0 word1')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(220);
    expect(excerpt).not.toMatch(/[*#[\]]/);
    expect(excerpt.slice(0, -1).split(' ').at(-1)).toMatch(/^word\d+$/);
  });
});

describe('computeWrapped calendar', () => {
  it('fills twelve months from December, the record day, weekdays and the longest streak', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, { finishedAt: '2025-12-06', rewatches: [pass('2026-01-17')] }),
          movie(2, { finishedAt: '2026-01-17' }),
          movie(3, { finishedAt: '2026-01-18' }),
          movie(4, { finishedAt: '2026-01-19' }),
          movie(5, { finishedAt: '2026-11-14' }),
        ],
      }),
      period,
    );
    const { calendar } = summary;
    expect(calendar.days).toBe(365);
    expect(calendar.months.map((month) => month.month)).toEqual([
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
    ]);
    expect(calendar.months[1]).toEqual({ month: '2026-01', count: 4 });
    expect(calendar.bestMonth).toEqual({ month: '2026-01', count: 4 });
    expect(calendar.recordDay).toEqual({ date: '2026-01-17', count: 2 });
    expect(calendar.activeDays).toBe(5);
    expect(calendar.weekdays).toEqual([1, 0, 0, 0, 0, 4, 1]);
    expect(calendar.favouriteWeekday).toBe(5);
    expect(calendar.streak).toEqual({ days: 3, start: '2026-01-17', end: '2026-01-19' });
    expect(summary.first).toMatchObject({ date: '2025-12-06', item: { id: 1 } });
    expect(summary.last).toMatchObject({ date: '2026-11-14', item: { id: 5 } });
  });
});
