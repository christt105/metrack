import { describe, expect, it } from 'vitest';
import { buildLibrary, entryDetail } from '../src/index.js';
import { input, movie, season, series } from './support.js';

const library = buildLibrary(
  input({
    movies: [
      movie({
        id: 1,
        title: 'Dune',
        slug: 'Dune',
        status: 'completed',
        finishedAt: '2025-03-05',
        rewatches: [{ startedAt: null, finishedAt: '2026-06-01' }],
        rating: 7,
        review: 'Mejor que [[Alien]] y [[Secreta]]',
      }),
      movie({ id: 2, title: 'Alien', slug: 'Alien' }),
      movie({ id: 3, title: 'Secreta', slug: 'Secreta', pendingReview: true }),
    ],
    series: [series({ id: 1, title: 'Lupin' })],
    seasons: [
      season({ id: 1, seriesId: 1, number: 1, status: 'completed' }),
      season({ id: 2, seriesId: 1, number: 2, pendingReview: true }),
    ],
  }),
);

describe('entryDetail', () => {
  it('holds what the page of the item shows', () => {
    expect(entryDetail(library, 'movie', 1)).toMatchObject({
      collection: 'movies',
      id: 1,
      title: 'Dune',
      status: 'completed',
      rating: 7,
      finishedAt: '2025-03-05',
      rewatches: ['2026-06-01'],
      links: [{ name: 'Alien', collection: 'movies', id: 2 }],
      related: null,
    });
  });

  it('lists the seasons a series shows', () => {
    expect(entryDetail(library, 'series', 1)?.related).toMatchObject({
      kind: 'seasons',
      entries: [{ collection: 'seasons', id: 1 }],
    });
  });

  it('is null for what the pages do not show', () => {
    expect(entryDetail(library, 'movie', 3)).toBeNull();
    expect(entryDetail(library, 'season', 2)).toBeNull();
    expect(entryDetail(library, 'book', 1)).toBeNull();
  });
});
