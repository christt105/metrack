import { describe, expect, it } from 'vitest';
import {
  matchByVerifiedCount,
  matchSourceEpisodes,
  type OrderedEpisode,
  type SourceEpisode,
} from '../src/index.js';

const source = (season: number, number: number, airDate: string | null): SourceEpisode => ({
  season,
  number,
  title: null,
  airDate,
});
const target = (
  tmdbId: number,
  seasonNumber: number,
  number: number,
  airDate: string | null,
): OrderedEpisode => ({ tmdbId, seasonNumber, number, airDate });

const idsOf = (pairs: Map<string, OrderedEpisode>) =>
  Object.fromEntries([...pairs].map(([key, episode]) => [key, episode.tmdbId]));

describe('matchSourceEpisodes', () => {
  it('follows the air dates when one side numbers the seasons by year', () => {
    const pairs = matchSourceEpisodes(
      [source(2001, 1, '2001-01-05'), source(2001, 2, '2001-01-12'), source(2002, 1, '2002-01-04')],
      [
        target(11, 1, 1, '2001-01-05'),
        target(12, 1, 2, '2001-01-12'),
        target(13, 1, 3, '2002-01-04'),
      ],
    );
    expect(idsOf(pairs)).toEqual({ s2001e1: 11, s2001e2: 12, s2002e1: 13 });
  });

  it('pairs a day with several episodes in order only when both sides have as many', () => {
    const both = ['2020-01-01', '2020-01-01'];
    const sources = both.map((day, i) => source(5, i + 1, day));
    const targets = both.map((day, i) => target(20 + i, 1, i + 1, day));
    expect(idsOf(matchSourceEpisodes(sources, targets))).toEqual({ s5e1: 20, s5e2: 21 });
    expect(matchSourceEpisodes(sources, targets.slice(1)).size).toBe(0);
  });

  it('accepts dates a few days apart inside a season of the same length', () => {
    const pairs = matchSourceEpisodes(
      [source(1, 1, '2020-01-01'), source(1, 2, null)],
      [target(1, 1, 1, '2020-01-03'), target(2, 1, 2, '2020-01-10')],
    );
    expect(idsOf(pairs)).toEqual({ s1e1: 1, s1e2: 2 });
  });

  it('leaves out a season that only looks alike', () => {
    expect(
      matchSourceEpisodes(
        [source(2, 1, '2020-01-01'), source(2, 2, '2020-01-08')],
        [target(1, 2, 1, '2021-05-01'), target(2, 2, 2, '2021-05-08')],
      ).size,
    ).toBe(0);
  });

  it('leaves out an episode the other side does not have', () => {
    const pairs = matchSourceEpisodes(
      [source(1, 1, '2020-01-01'), source(1, 2, '2020-01-08'), source(1, 3, '2020-01-15')],
      [target(1, 1, 1, '2020-01-01'), target(3, 1, 2, '2020-01-15')],
    );
    expect(idsOf(pairs)).toEqual({ s1e1: 1, s1e3: 3 });
  });

  it('never gives one TMDB episode to two', () => {
    const pairs = matchSourceEpisodes(
      [source(1, 1, '2020-01-02'), source(9, 1, '2020-01-01')],
      [target(1, 1, 1, '2020-01-01')],
    );
    expect(pairs.size).toBe(0);
  });
});

describe('matchByVerifiedCount', () => {
  const list = [
    target(1, 1, 1, '2020-01-01'),
    target(2, 1, 2, '2020-01-08'),
    target(3, 2, 1, '2021-01-01'),
    target(4, 2, 2, '2099-01-01'),
  ];
  const watch = (season: number, number: number) => ({ season, number, watchedOn: null });
  const match = (watched: ReturnType<typeof watch>[], total: number | null) =>
    idsOf(matchByVerifiedCount(watched, total, '2026-01-01', list));

  it('takes the same position when the counts and the earlier seasons agree', () => {
    const watched = [watch(1, 1), watch(1, 2), watch(2, 1)];
    expect(match(watched, 3)).toEqual({ s1e1: 1, s1e2: 2, s2e1: 3 });
    expect(match(watched, 4)).toEqual({ s1e1: 1, s1e2: 2, s2e1: 3 });
  });

  it('matches nothing when anything disagrees', () => {
    expect(match([watch(1, 1), watch(1, 2)], 7)).toEqual({});
    expect(match([watch(1, 1), watch(1, 2)], null)).toEqual({});
    expect(match([watch(1, 1), watch(2, 1)], 4)).toEqual({});
    expect(match([watch(1, 3)], 4)).toEqual({});
  });
});
