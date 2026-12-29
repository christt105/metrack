import { describe, expect, it } from 'vitest';
import type { AnimeTable } from '@metrack/domain';
import text from '../src/assets/animeTmdb.json?raw';
import { reduceAnimeLists } from '../scripts/reduceAnimeLists';

describe('reduceAnimeLists', () => {
  it('keeps the movie, or the series with its season and offset', () => {
    const tv = { themoviedb_id: { tv: 5 } };
    expect(
      reduceAnimeLists([
        { mal_id: 3, themoviedb_id: { movie: [30] } },
        { mal_id: 1, ...tv, season: { tvdb: 1, tmdb: 1 } },
        { mal_id: 2, ...tv, season: { tvdb: 1, tmdb: 1 }, episode_offset: { tvdb: 12, tmdb: 12 } },
        { mal_id: 4, themoviedb_id: { tv: 6 } },
        { mal_id: 5, ...tv, season: { tvdb: 0 } },
        { mal_id: 6, ...tv, season: { tvdb: 0, tmdb: 0 } },
        { mal_id: 7 },
        { ...tv, season: { tmdb: 9 } },
      ]),
    ).toEqual({
      movies: { 3: 30 },
      series: { 1: [5, 1], 2: [5, 1, 12], 4: [6], 5: [5, 0], 6: [5, 0] },
    });
  });

  it('leaves out what has no single certain place', () => {
    const at = (mal_id: number, tv: number, tmdb?: number) => ({
      mal_id,
      themoviedb_id: { tv },
      ...(tmdb === undefined ? {} : { season: { tvdb: tmdb, tmdb } }),
    });
    expect(
      reduceAnimeLists([
        { mal_id: 1, themoviedb_id: { movie: [1, 2] } },
        { mal_id: 2, themoviedb_id: { movie: [3] } },
        { mal_id: 3, themoviedb_id: { movie: [3] } },
        at(4, 5, 1),
        at(5, 5, 1),
        at(6, 6),
        at(7, 6),
        { ...at(8, 7, 15), episode_offset: { tvdb: 24 } },
        { ...at(9, 8, 1), episode_offset: { tmdb: -1 } },
      ]),
    ).toEqual({ movies: {}, series: {} });
  });
});

describe('the anime table of the app', () => {
  const table = JSON.parse(text) as AnimeTable;

  it('says where it comes from and its licence', () => {
    expect(table.source).toBe('https://github.com/Fribb/anime-lists');
    expect(table.license).toContain('ODbL-1.0');
    expect(table.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('holds only ids, seasons and offsets', () => {
    const whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
    expect(Object.values(table.movies).every(whole)).toBe(true);
    expect(Object.values(table.series).every((p) => p.length <= 3 && p.every(whole))).toBe(true);
    expect(Object.keys(table.movies).length).toBeGreaterThan(1000);
    expect(Object.keys(table.series).length).toBeGreaterThan(5000);
  });
});
