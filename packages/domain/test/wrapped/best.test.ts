import { describe, expect, it } from 'vitest';
import { computeWrapped, wrappedPeriodOf } from '../../src/index.js';
import { book, game, library, movie, season, series } from './fixtures.js';

const period = wrappedPeriodOf(2026);

describe('best of the year', () => {
  it('gives a category with enough rated items its own list with its highest level, in date order', () => {
    const movies = Array.from({ length: 8 }, (_, index) =>
      movie(index + 1, {
        finishedAt: `2026-0${(index % 9) + 1}-0${8 - index}`,
        rating: index === 7 ? 6 : 7,
      }),
    );
    const summary = computeWrapped(library({ movies }), period);
    expect(summary.best).toHaveLength(1);
    const [list] = summary.best;
    expect(list).toMatchObject({ category: 'movie', rating: 7, total: 7 });
    expect(list!.items.map((entry) => entry.item.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('shows the highest level present when nothing is a crown', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, { finishedAt: '2026-01-01', rating: 5 }),
          movie(2, { finishedAt: '2026-01-02', rating: 4 }),
          movie(3, { finishedAt: '2026-01-03', rating: 5 }),
        ],
      }),
      period,
    );
    expect(summary.best).toEqual([
      expect.objectContaining({ category: 'movie', rating: 5, total: 2 }),
    ]);
  });

  it('merges the categories with few rated items into one list', () => {
    const summary = computeWrapped(
      library({
        movies: [
          movie(1, { finishedAt: '2026-01-01', rating: 7 }),
          movie(2, { finishedAt: '2026-01-02', rating: 7 }),
          movie(3, { finishedAt: '2026-01-03', rating: 6 }),
        ],
        series: [series(10)],
        seasons: [season(100, 10, { finishedAt: '2026-02-01', watchedCount: 3, rating: 7 })],
        videogames: [game(5, { lastPlayedAt: '2026-04-01T10:00:00Z', rating: 7 })],
        books: [book(7, { finishedAt: '2026-03-01', rating: 6 }), book(8, { rating: 7 })],
      }),
      period,
    );
    expect(summary.best.map((list) => [list.category, list.rating, list.total])).toEqual([
      ['movie', 7, 2],
      ['mixed', 7, 2],
    ]);
    expect(summary.best[1]!.items.map((entry) => [entry.item.kind, entry.date])).toEqual([
      ['season', '2026-02-01'],
      ['videogame', '2026-04-01'],
    ]);
    expect(summary.covers.map((item) => `${item.kind}:${item.id}`)).toEqual([
      'movie:1',
      'movie:2',
      'season:100',
      'videogame:5',
      'movie:3',
      'book:7',
    ]);
  });
});
