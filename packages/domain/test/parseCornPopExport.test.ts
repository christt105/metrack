import { describe, expect, it } from 'vitest';
import { CornPopFormatError, parseCornPopExport } from '../src/index.js';

const LATEST = '2026-06-02';

function file(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    app: 'CornPop',
    schemaVersion: 1,
    exportedAt: '2026-06-01T10:00:00.000Z',
    shows: [
      {
        ref: 'show_tvmaze_9001',
        title: 'Lighthouse Diaries',
        status: 'watching',
        favorite: true,
        totalEpisodes: 12,
        watched: {
          s1e1: { watchedAt: '2025-01-05T23:40:00.123456' },
          s1e2: { watchedAt: '2025-01-06T00:10:00.000' },
        },
      },
      { ref: 'show_imdb_tt9000001', title: 'Paper Boats', watched: {} },
    ],
    movies: [
      {
        ref: 'movie_imdb_tt9000002',
        title: 'The Quiet Harbour',
        year: '2019',
        status: 'completed',
        watchedAt: '2024-11-30T21:00:00.000',
      },
    ],
    ...over,
  };
}

const parse = (value: unknown) => parseCornPopExport(JSON.stringify(value), LATEST);

function failure(run: () => unknown): Pick<CornPopFormatError, 'code' | 'path'> {
  try {
    run();
  } catch (error) {
    if (error instanceof CornPopFormatError) return { code: error.code, path: error.path };
    throw error;
  }
  throw new Error('it was accepted');
}

describe('parseCornPopExport', () => {
  it('reads shows and movies with their days as written', () => {
    expect(parse(file())).toEqual({
      exportedOn: '2026-06-01',
      shows: [
        {
          title: 'Lighthouse Diaries',
          ref: { kind: 'series', source: 'tvmaze', id: '9001' },
          favorite: true,
          totalEpisodes: 12,
          watched: [
            { season: 1, number: 1, watchedOn: '2025-01-05' },
            { season: 1, number: 2, watchedOn: '2025-01-06' },
          ],
        },
        {
          title: 'Paper Boats',
          ref: { kind: 'series', source: 'imdb', id: 'tt9000001' },
          favorite: false,
          totalEpisodes: null,
          watched: [],
        },
      ],
      movies: [
        {
          title: 'The Quiet Harbour',
          year: 2019,
          ref: { kind: 'movie', source: 'imdb', id: 'tt9000002' },
          favorite: false,
          watched: true,
          watchedOn: '2024-11-30',
        },
      ],
    });
  });

  it('keeps a title whose reference it does not know, without one', () => {
    const shows = [{ ref: 'show_other_5', title: 'Odd One', watched: {} }];
    expect(parse(file({ shows })).shows[0]?.ref).toBeNull();
  });

  it('gives an IMDb id the zeros it is written without', () => {
    const shows = [{ ref: 'show_imdb_90001', title: 'Paper Boats', watched: {} }];
    expect(parse(file({ shows })).shows[0]?.ref?.id).toBe('tt0090001');
  });

  it('refuses what is not a CornPop export of version 1', () => {
    expect(failure(() => parseCornPopExport('{', LATEST)).code).toBe('not_json');
    expect(failure(() => parse([])).code).toBe('not_cornpop');
    expect(failure(() => parse(null)).code).toBe('not_cornpop');
    expect(failure(() => parse(file({ app: 'Other' }))).code).toBe('not_cornpop');
    expect(failure(() => parse(file({ schemaVersion: 2 }))).code).toBe('unsupported_version');
    expect(failure(() => parse(file({ schemaVersion: '1' }))).code).toBe('unsupported_version');
  });

  it.each([
    [{ shows: undefined }, 'shows'],
    [{ movies: {} }, 'movies'],
    [{ exportedAt: 'yesterday' }, 'exportedAt'],
    [{ shows: [null] }, 'shows[0]'],
    [{ shows: [{ ref: 'show_tvmaze_1', watched: {} }] }, 'shows[0].title'],
    [{ shows: [{ ref: 'show_tvmaze_1', title: 'A', watched: [] }] }, 'shows[0].watched'],
    [{ shows: [{ ref: 'show_tvmaze_1', title: 'A', watched: { e1: {} } }] }, 'shows[0].watched.e1'],
    [{ movies: [{ ref: 'movie_imdb_tt1', title: 'A', watchedAt: 5 }] }, 'movies[0].watchedAt'],
  ])('says where a malformed field is: %j', (over, path) => {
    expect(failure(() => parse(file(over)))).toEqual({ code: 'invalid', path });
  });

  it.each(['2025-02-30T10:00:00', '2026-06-03T00:00:00', '2025-1-1', ''])(
    'refuses the impossible or future day %j',
    (watchedAt) => {
      const shows = [{ ref: 'show_tvmaze_1', title: 'A', watched: { s1e1: { watchedAt } } }];
      expect(failure(() => parse(file({ shows })))).toEqual({
        code: 'invalid',
        path: 'shows[0].watched.s1e1.watchedAt',
      });
    },
  );
});
