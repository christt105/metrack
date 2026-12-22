import { expect, it } from 'vitest';
import { buildLibrary, publicPreview } from '../src/index.js';
import { HASH_A, input, movie, season, series } from './support.js';

it('selects published artwork in activity order and counts a series only once', () => {
  const avatar = `/api/images/${HASH_A}`;
  const library = buildLibrary(
    input({
      profile: { avatar, intro: 'Ana', about: null, description: null, giscus: null },
      movies: [
        movie({
          id: 1,
          title: 'Recent',
          status: 'completed',
          finishedAt: '2026-03-05',
          cover: 'https://image.tmdb.org/t/p/original/recent.jpg',
          banner: 'https://image.tmdb.org/t/p/original/banner.jpg',
        }),
        movie({
          id: 2,
          title: 'Rewatched',
          status: 'completed',
          finishedAt: '2026-01-01',
          rewatches: [{ startedAt: null, finishedAt: '2026-04-01' }],
          cover: 'https://image.tmdb.org/t/p/original/rewatched.jpg',
        }),
        movie({
          id: 3,
          title: 'Hidden',
          status: 'completed',
          finishedAt: '2026-05-01',
          pendingReview: true,
          cover: 'https://image.tmdb.org/t/p/original/hidden.jpg',
          banner: 'https://image.tmdb.org/t/p/original/hidden.jpg',
        }),
      ],
      series: [series({ id: 1, title: 'A series' })],
      seasons: [
        season({ id: 1, seriesId: 1, number: 1, status: 'completed' }),
        season({ id: 2, seriesId: 1, number: 2, status: 'completed' }),
      ],
    }),
  );
  expect(publicPreview(library)).toEqual({
    handle: library.handle,
    name: 'Ana',
    counts: '2 películas · 1 serie · 0 juegos',
    banner: 'https://image.tmdb.org/t/p/w1280/banner.jpg',
    avatar: `/u/${library.handle}/images/${HASH_A}?w=342`,
    covers: [
      'https://image.tmdb.org/t/p/w342/rewatched.jpg',
      'https://image.tmdb.org/t/p/w342/recent.jpg',
    ],
  });
});
