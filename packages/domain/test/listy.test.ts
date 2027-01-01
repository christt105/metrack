import { describe, expect, it } from 'vitest';
import {
  ListyFormatError,
  mergeListyExports,
  parseListyExport,
  placeListyEpisodes,
  placeListyMarked,
  placeListySeasons,
  type ListySeason,
  type OrderedEpisode,
} from '../src/index.js';

const LATEST = '2026-06-02';

const file = (lists: unknown[], appLocale = 'es-ES'): string =>
  JSON.stringify({ engine_version: 25, appLocale, date_export: '1/6/26 10:00:00', lists });

const item = (over: Record<string, unknown>) => ({
  title: 'Paper Lantern',
  marked: false,
  dateAdded: '1/2/26 10:00:00',
  dateUpdated: '3/4/26 10:00:00',
  url: 'https://www.themoviedb.org/movie/900-paper-lantern',
  attributes: [],
  ...over,
});

const attributes = (values: Record<string, string>) =>
  Object.entries(values).map(([key, value]) => ({ key, value }));

const season = (position: number, flags: string, title: string | null = null): ListySeason => ({
  position,
  title,
  watched: [...flags].map((flag) => flag === '1'),
  completedOn: null,
});

const episodes = (seasonNumber: number, count: number, first = 1): OrderedEpisode[] =>
  Array.from({ length: count }, (_, index) => ({
    tmdbId: seasonNumber * 1000 + index,
    seasonNumber,
    number: first + index,
    airDate: `2026-01-${String(index + 1).padStart(2, '0')}`,
  }));

describe('parseListyExport', () => {
  it('reads movies and series and counts the lists of other kinds', () => {
    const read = parseListyExport(
      file([
        { type: 'Movies', items: [item({ marked: true, dateDone: '3/4/26 21:00:00' })] },
        {
          type: 'TV Shows',
          items: [
            item({
              url: 'https://www.themoviedb.org/tv/700',
              attributes: attributes({
                RATING: '8.0',
                SEASON_TITLE2: 'Season 1',
                SEASON_EPISODES2: '• 8',
                SEASON_EPISODES_COMPLETION2: '10',
                SEASON_COMPLETED_AT2: '2026-03-05 05:00:00',
                SEASON_COMPLETED_AT3: '1970-01-01 01:00:00',
              }),
            }),
          ],
        },
        { type: 'Comics', items: [] },
        { type: 'Podcasts', items: [] },
      ]),
      LATEST,
    );
    expect(read.unsupportedLists).toBe(2);
    expect(read.movies).toEqual([
      {
        title: 'Paper Lantern',
        tmdbId: 900,
        marked: true,
        doneOn: '2026-04-03',
        updatedOn: '2026-04-03',
      },
    ]);
    expect(read.series[0]?.tmdbId).toBe(700);
    expect(read.series[0]?.seasons).toEqual([
      { position: 2, title: 'Season 1', watched: [true, false], completedOn: '2026-03-05' },
      { position: 3, title: null, watched: null, completedOn: null },
    ]);
  });

  it('reads games and books by their title, year and author', () => {
    const read = parseListyExport(
      file([
        {
          type: 'Videogames',
          items: [
            item({
              title: 'Glass Garden',
              marked: true,
              dateDone: '3/4/26 21:00:00',
              url: 'https://m.imdb.com/title/tt0000001/',
              attributes: attributes({ DATE: '2019', RATING: '8.1' }),
            }),
            item({ title: 'Handmade', url: '', attributes: [] }),
          ],
        },
        {
          type: 'Books',
          items: [
            item({
              title: 'Salt Road',
              url: 'https://www.goodreads.com/book/show/12-salt-road',
              attributes: attributes({ AUTHOR: 'Ada Reed', YEAR: '1999' }),
            }),
          ],
        },
      ]),
      LATEST,
    );
    expect(read.unsupportedLists).toBe(0);
    expect(read.games).toMatchObject([
      {
        title: 'Glass Garden',
        sourceId: 'tt0000001',
        year: 2019,
        marked: true,
        doneOn: '2026-04-03',
      },
      { title: 'Handmade', sourceId: null, year: null, marked: false },
    ]);
    expect(read.books).toMatchObject([
      { title: 'Salt Road', sourceId: '12', year: 1999, author: 'Ada Reed' },
    ]);
    const merged = mergeListyExports([read, read]);
    expect([merged.games.length, merged.books.length]).toEqual([2, 1]);
  });

  it.each([
    ['es-ES', '3/4/26 1:00:00', '2026-04-03'],
    ['en-US', '3/4/26 1:00:00 AM', '2026-03-04'],
    ['es-ES', '1/1/70 1:00:00', null],
    ['es-ES', '30/2/26 1:00:00', null],
    ['es-ES', '3/6/26 1:00:00', null],
    ['es-ES', 'yesterday', null],
  ])('reads the %s date %s', (locale, dateDone, expected) => {
    const read = parseListyExport(
      file([{ type: 'Movies', items: [item({ dateDone })] }], locale),
      LATEST,
    );
    expect(read.movies[0]?.doneOn).toBe(expected);
  });

  it('leaves without an id what has no TMDB address', () => {
    const read = parseListyExport(file([{ type: 'Movies', items: [item({ url: '' })] }]), LATEST);
    expect(read.movies[0]?.tmdbId).toBeNull();
  });

  it.each([
    ['{', 'not_json'],
    ['{"app":"Other"}', 'not_listy'],
    ['null', 'not_listy'],
    [file([{ type: 'Movies', items: [{ marked: true }] }]), 'invalid'],
  ])('refuses %s', (text, code) => {
    expect(() => parseListyExport(text, LATEST)).toThrowError(ListyFormatError);
    expect(() => parseListyExport(text, LATEST)).toThrowError(new RegExp(code));
  });

  it('takes a title in several files once, the marked one first', () => {
    const marked = parseListyExport(
      file([{ type: 'Movies', items: [item({ marked: true })] }]),
      LATEST,
    );
    const planned = parseListyExport(file([{ type: 'Movies', items: [item({})] }]), LATEST);
    const merged = mergeListyExports([marked, planned]);
    expect(merged.movies).toHaveLength(1);
    expect(merged.movies[0]?.marked).toBe(true);
  });
});

describe('placeListySeasons', () => {
  const numbers = (seasons: ListySeason[], tmdb: number[]) =>
    placeListySeasons(seasons, tmdb).map((place) => place.number);

  it('takes one off when the first position is the specials', () => {
    const seasons = [season(1, '00', 'Especiales'), season(2, '10'), season(3, '11')];
    expect(numbers(seasons, [1, 2])).toEqual([1, 2]);
  });

  it('takes one off when the first position is missing', () => {
    expect(numbers([season(2, '1')], [1, 2, 3])).toEqual([1]);
  });

  it('keeps the position when the first one is a season', () => {
    expect(numbers([season(1, '1', 'Season 1'), season(2, '1')], [1, 2])).toEqual([1, 2]);
  });

  it('marks watched specials as season 0', () => {
    expect(numbers([season(1, '1', 'Specials'), season(2, '1')], [1])).toEqual([0, 1]);
  });

  it('places nothing when the list may start with specials under another name', () => {
    expect(numbers([season(1, '1', 'Extra stuff'), season(2, '1')], [1])).toEqual([null, null]);
  });

  it('places nothing past a gap in the TMDB numbers', () => {
    expect(numbers([season(1, '1'), season(3, '1')], [1, 3, 4])).toEqual([1, null]);
  });
});

describe('placeListyEpisodes', () => {
  it('takes the flags as the episodes of the season in order', () => {
    const watched = { ...season(1, '011'), completedOn: '2026-02-01' };
    const places = [{ season: watched, number: 1 }];
    const { placed, unplaced } = placeListyEpisodes(places, episodes(1, 3, 40), []);
    expect(placed.map((w) => [w.episode.number, w.watchedOn])).toEqual([
      [41, '2026-02-01'],
      [42, '2026-02-01'],
    ]);
    expect(unplaced).toEqual([]);
  });

  it.each([
    [1, 2, [], 'other_length'],
    [1, 3, [1], 'unread'],
    [0, 3, [], 'special'],
    [null, 3, [], 'unverified'],
  ] as const)('leaves out season %s with %s episodes', (number, count, unread, reason) => {
    const places = [{ season: season(1, '100'), number }];
    const { placed, unplaced } = placeListyEpisodes(places, episodes(1, count), unread);
    expect(placed).toEqual([]);
    expect(unplaced).toEqual([{ season: number ?? 1, number: 1, reason }]);
  });
});

describe('placeListyMarked', () => {
  it('takes the regular episodes aired by the day', () => {
    const all = [
      ...episodes(0, 2),
      ...episodes(1, 3),
      { tmdbId: 5, seasonNumber: 1, number: 4, airDate: null },
    ];
    const placed = placeListyMarked(all, '2026-01-02', '2026-01-02');
    expect(placed.map((w) => w.episode.tmdbId)).toEqual([1000, 1001]);
    expect(placed.every((w) => w.watchedOn === '2026-01-02')).toBe(true);
  });
});
