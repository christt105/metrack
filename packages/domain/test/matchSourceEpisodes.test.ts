import { describe, expect, it } from 'vitest';
import {
  matchByVerifiedCount,
  matchSourceEpisodes,
  shiftDay,
  type ImportEpisode,
  type SourceEpisode,
} from '../src/index.js';

const source = (
  season: number,
  number: number,
  airDate: string | null,
  title: string | null = null,
): SourceEpisode => ({ season, number, title, airDate });
const target = (
  tmdbId: number,
  seasonNumber: number,
  number: number,
  airDate: string | null,
  title: string | null = null,
): ImportEpisode => ({ tmdbId, seasonNumber, number, airDate, title });

const idsOf = (pairs: ReadonlyMap<string, { tmdbId: number }>) =>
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

const START = '2020-03-02';
/** One season aired on those days after `START`; the TMDB id of each episode is its season and number. */
const sources = (season: number, days: number[], titles: string[] = []) =>
  days.map((day, i) => source(season, i + 1, shiftDay(START, day), titles[i] ?? null));
const targets = (season: number, days: number[], titles: string[] = []) =>
  days.map((day, i) =>
    target(season * 100 + i + 1, season, i + 1, shiftDay(START, day), titles[i] ?? null),
  );
const matched = (a: SourceEpisode[], b: ImportEpisode[]) => idsOf(matchSourceEpisodes(a, b));
const inPlace = (season: number, numbers: number[]) =>
  Object.fromEntries(numbers.map((n) => [`s${season}e${n}`, season * 100 + n]));
const upTo = (length: number) => Array.from({ length }, (_, i) => i + 1);
const weekly = (length: number, from = 0) => upTo(length).map((n) => from + (n - 1) * 7);
const daily = (length: number, from = 0) => upTo(length).map((n) => from + n - 1);
const WORDS = 'Amber Birch Cedar Dune Ember Fjord Grove Heath Islet Jetty Knoll Lagoon'.split(' ');

describe('matchSourceEpisodes when a shared day misleads', () => {
  const premiere = [0, 0, 0, ...weekly(7, 7)];

  it('does not follow the days of a season with three episodes on the first one', () => {
    expect(matched(sources(1, premiere), targets(1, weekly(10)))).toEqual({});
    const generic = upTo(10).map((n) => `Episode ${n}`);
    expect(matched(sources(1, premiere, generic), targets(1, weekly(10), generic))).toEqual({});
  });

  it('places that season when the titles settle it', () => {
    expect(matched(sources(1, premiere, WORDS), targets(1, weekly(10), WORDS))).toEqual(
      inPlace(1, upTo(10)),
    );
  });

  it('places only the episodes with a title of their own', () => {
    const some = WORDS.map((word, i) => (i % 2 === 0 ? word : `Episode ${i + 1}`));
    expect(matched(sources(1, premiere, some), targets(1, weekly(10), some))).toEqual(
      inPlace(1, [1, 3, 5, 7, 9]),
    );
  });

  it('does the same when the seasons have different lengths', () => {
    for (const length of [7, 8, 9, 11, 14]) {
      expect(matched(sources(1, premiere), targets(1, weekly(length))), `${length}`).toEqual({});
    }
  });

  it('does the same when one side numbers the season by year', () => {
    expect(matched(sources(2020, premiere), targets(1, weekly(10)))).toEqual({});
  });

  it('keeps the other seasons of the series', () => {
    const pairs = matched(
      [
        ...sources(1, weekly(3)),
        ...sources(
          2,
          premiere.map((d) => d + 300),
        ),
      ],
      [...targets(1, weekly(3)), ...targets(2, weekly(10, 300))],
    );
    expect(pairs).toEqual(inPlace(1, upTo(3)));
  });

  it('leaves out the episodes after a week without one that only one side has', () => {
    expect(matched(sources(1, weekly(6)), targets(1, [0, ...weekly(6, 14)]))).toEqual(
      inPlace(1, [1]),
    );
  });

  it('leaves out the pairs that break the order of the series', () => {
    const pairs = matched(
      [...sources(1, weekly(4)), ...sources(3, [700, 707])],
      [...targets(1, [0, 700, 14, 21]), ...targets(3, [900, 707])],
    );
    expect(pairs).toEqual({ ...inPlace(1, [1, 3, 4]), s3e2: 302 });
    expect(matched(sources(1, [0, 7]), targets(1, [7, 0, 30]))).toEqual({});
  });

  it('goes on after a difference that both sides make up for', () => {
    const days = weekly(12);
    const early = days.map((day, i) => (i === 4 ? day - 3 : day));
    const pairs = matched(sources(2019, [...days.slice(0, 5), 28, ...days.slice(6)]), [
      ...targets(1, early.slice(0, 8)),
      ...targets(2, early.slice(8)),
    ]);
    expect(Object.values(pairs)).toEqual([101, 102, 103, 104, 107, 108, 201, 202, 203, 204]);
  });

  it('leaves out only the episodes between two differences that cancel out', () => {
    const pairs = matched(sources(2019, [0, 7, 14, 21, 28, 35, 49, 56]), [
      ...targets(1, [0, 7, 21, 28]),
      ...targets(2, [35, 42, 49, 56]),
    ]);
    expect(pairs).toEqual({ s2019e1: 101, s2019e2: 102, s2019e7: 203, s2019e8: 204 });
  });

  it('follows the days across seasons cut at different places', () => {
    const pairs = matched(sources(1, weekly(12)), [
      ...targets(1, weekly(8)),
      ...targets(2, weekly(4, 56)),
    ]);
    expect(pairs).toEqual({
      ...inPlace(1, upTo(8)),
      s1e9: 201,
      s1e10: 202,
      s1e11: 203,
      s1e12: 204,
    });
  });
});

describe('matchSourceEpisodes with titles', () => {
  it('ignores case, accents, punctuation and the leading article', () => {
    const pairs = matched(
      [source(1, 1, '2020-01-01', "The Café & the Cat's Bell")],
      [target(1, 1, 1, '2020-02-01', 'Cafe and the Cats bell!')],
    );
    expect(pairs).toEqual({ s1e1: 1 });
  });

  it('gives no weight to a generic title', () => {
    for (const title of ['Episode 1', 'Part One', 'Chapter IV', 'S01E01', '#1', 'TBA', 'Finale']) {
      const pairs = matched(
        [source(1, 1, '2020-01-01', title)],
        [target(1, 1, 1, '2020-02-01', title)],
      );
      expect(pairs, title).toEqual({});
    }
  });

  it('gives no weight to a title repeated on either side', () => {
    const one = [source(1, 1, '2020-01-01', 'Echo')];
    const two = [target(1, 1, 1, '2020-02-01', 'Echo'), target(2, 1, 2, '2020-03-01', 'Echo')];
    expect(matched(one, two)).toEqual({});
    const repeated = [...one, source(1, 2, '2020-06-01', 'Echo')];
    expect(matched(repeated, two.slice(0, 1))).toEqual({});
  });

  it('rules out a pair by day whose title belongs to another episode', () => {
    const pairs = matched(
      [source(1, 1, '2020-01-01', 'Echo'), source(1, 2, '2020-01-08', 'Mist')],
      [
        target(1, 1, 1, '2020-01-01', 'Low Tide'),
        target(2, 1, 2, '2020-01-08', 'Mist'),
        target(90, 9, 1, '2028-01-01', 'Echo'),
      ],
    );
    expect(pairs).toEqual({ s1e2: 2 });
  });

  it('rules out a pair by position in the same way', () => {
    const pairs = matched(
      [source(1, 1, null, 'Echo'), source(1, 2, null)],
      [target(1, 1, 1, null), target(2, 1, 2, null), target(90, 9, 1, '2028-01-01', 'Echo')],
    );
    expect(pairs).toEqual({ s1e2: 2 });
  });

  it('does not place an episode by a title that neither place nor date confirms', () => {
    expect(
      matched([source(1, 1, '2020-01-01', 'Echo')], [target(90, 9, 1, '2028-01-01', 'Echo')]),
    ).toEqual({});
  });

  it('takes a different wording as nothing', () => {
    const pairs = matched(
      sources(1, weekly(3), ['Amber', 'Birch', 'Cedar']),
      targets(1, weekly(3), ['Amber', 'The Birch Tree', 'Pines']),
    );
    expect(pairs).toEqual(inPlace(1, upTo(3)));
  });

  it('tells apart two episodes of one day listed in another order', () => {
    const pairs = matched(
      sources(1, [0, 0, 7], ['Amber', 'Birch', 'Cedar']),
      targets(1, [0, 0, 7], ['Birch', 'Amber', 'Cedar']),
    );
    expect(pairs).toEqual({ s1e1: 102, s1e2: 101, s1e3: 103 });
  });
});

describe('matchSourceEpisodes one day apart', () => {
  it('accepts the same season and number', () => {
    expect(matched(sources(1, weekly(5)), targets(1, weekly(7, 1)))).toEqual(inPlace(1, upTo(5)));
  });

  it('accepts one episode among others on their day', () => {
    expect(matched(sources(1, [0, 7, 14]), targets(1, [0, 8, 14, 21]))).toEqual(
      inPlace(1, upTo(3)),
    );
  });

  it('does not accept two days, nor another number', () => {
    expect(matched(sources(1, weekly(5)), targets(1, weekly(7, 2)))).toEqual({});
    expect(matched(sources(1, [0]), targets(1, [-30, 1]))).toEqual({});
  });

  it('leaves out a daily series numbered one episode off', () => {
    for (const length of [9, 10, 11]) {
      for (const from of [-1, 1]) {
        const pairs = matched(sources(1, daily(10)), targets(1, daily(length, from)));
        expect(pairs, `${length} episodes from day ${from}`).toEqual({});
      }
    }
  });

  it('leaves out a series on alternate days dated a day later', () => {
    const alternate = (length: number, from: number) => upTo(length).map((n) => from + n * 2);
    expect(matched(sources(1, alternate(6, 0)), targets(1, alternate(8, 1)))).toEqual({});
  });

  it('is not used in a season whose other pairs are numbered differently', () => {
    const pairs = matched(sources(1, [0, 7, 14, 40]), targets(1, [0, 14, 30, 41]));
    expect(pairs).toEqual({ s1e1: 101 });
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
