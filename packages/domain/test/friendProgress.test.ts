import { describe, expect, it } from 'vitest';
import {
  friendProgress,
  friendProgressSeasons,
  needsEpisodeWatches,
  planFriendProgress,
  type Episode,
  type EpisodeWatches,
  type FriendProgressInput,
  type Season,
} from '../src/index.js';

const TODAY = '2026-03-05';

const season = (number: number, patch: Partial<Season> = {}): Season => ({
  id: number + 10,
  seriesId: 1,
  number,
  tmdbSeasonNumber: number,
  jellyfinId: null,
  title: null,
  overview: null,
  firstAirDate: '2020-01-01',
  episodeCount: 4,
  watchedCount: 0,
  skippedCount: 0,
  wantsRewatch: false,
  slug: null,
  tags: [],
  cover: null,
  banner: null,
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
  ...patch,
});

const key = (seasonNumber: number, number: number) => seasonNumber * 100 + number;

const catalog = (seasonNumber: number, airDates: (string | null)[]): Episode[] =>
  airDates.map((airDate, index) => ({
    number: index + 1,
    title: null,
    airDate,
    runtime: null,
    tmdbId: key(seasonNumber, index + 1),
    overview: null,
    stillPath: null,
  }));

const OLD = Array.from({ length: 4 }, () => '2020-01-01');

const watched = (seasonNumber: number, ...numbers: number[]): EpisodeWatches =>
  Object.fromEntries(numbers.map((number) => [String(key(seasonNumber, number)), []]));

interface Extra extends Partial<Pick<FriendProgressInput, 'skipped' | 'nextAirDate'>> {
  watches?: EpisodeWatches;
  catalogs?: Record<number, Episode[]>;
}

function progress(seasons: Season[], { catalogs = {}, watches = {}, ...extra }: Extra = {}) {
  const plan = planFriendProgress(seasons, TODAY);
  if (!plan) return null;
  const stored = new Map(
    seasons.flatMap(({ id, number }) => {
      const episodes = catalogs[number];
      return episodes && friendProgressSeasons(plan).includes(id)
        ? [[id, { episodes, source: 'tmdb' as const }] as const]
        : [];
    }),
  );
  return friendProgress({
    plan,
    catalogs: stored,
    viewings: (catalogs[plan.season.number] ?? []).map(
      ({ tmdbId }) => watches[String(tmdbId)] ?? null,
    ),
    skipped: [],
    nextAirDate: null,
    today: TODAY,
    ...extra,
  });
}

const done = (number: number, patch: Partial<Season> = {}) =>
  season(number, { status: 'completed', watchedCount: 4, ...patch });
const current = (number: number, patch: Partial<Season> = {}) =>
  season(number, { status: 'in_progress', ...patch });
const both = { 1: catalog(1, OLD), 2: catalog(2, OLD) };

describe('friendProgress', () => {
  it('tells the furthest episode watched, with episodes left out before it', () => {
    expect(
      progress([done(1), current(2)], { catalogs: both, watches: watched(2, 1, 2, 4) }),
    ).toEqual({ state: 'watching', season: 2, episode: 4, rewatch: false });
  });

  it('is on the last season in progress with something watched', () => {
    const catalogs = { ...both, 3: catalog(3, OLD) };
    const seasons = [
      current(1, { watchedCount: 2 }),
      current(2, { watchedCount: 1 }),
      current(3),
      season(4),
    ];
    const watches = { ...watched(1, 1, 2), ...watched(2, 3) };
    expect(progress(seasons, { catalogs, watches })).toEqual({
      state: 'watching',
      season: 2,
      episode: 3,
      rewatch: false,
    });
    expect(progress([current(1), current(2)], { catalogs })).toMatchObject({ season: 1 });
    const all = { ...watched(1, 1), ...watched(2, 1, 2, 3, 4) };
    expect(progress(seasons, { catalogs, watches: all })).toMatchObject({
      state: 'watching',
      season: 2,
      episode: 4,
    });
  });

  it('does not count an abandoned viewing', () => {
    const watches = {
      ...watched(1, 1),
      103: [{ startedAt: null, finishedAt: '2026-02-01', abandonedAt: '2026-02-02' }],
    };
    expect(progress([current(1)], { catalogs: both, watches })).toMatchObject({ episode: 1 });
  });

  it('passes over the skipped episodes', () => {
    const shown = progress([current(1)], {
      catalogs: both,
      watches: watched(1, 1),
      skipped: ['102'],
    });
    expect(shown).toMatchObject({ state: 'watching', season: 1, episode: 1 });
  });

  it('tells the last episode of a season watched only from its middle', () => {
    expect(progress([current(1)], { catalogs: both, watches: watched(1, 3) })).toMatchObject({
      state: 'watching',
      episode: 3,
    });
  });

  it('tells a season started without any episode', () => {
    expect(progress([done(1), current(2)], { catalogs: both })).toMatchObject({
      state: 'watching',
      season: 2,
      episode: null,
    });
  });

  it('counts the episodes of a season without a catalog', () => {
    expect(progress([current(1, { watchedCount: 3 })])).toMatchObject({
      state: 'watching',
      episode: 3,
    });
    expect(progress([current(1)])).toMatchObject({ state: 'watching', episode: null });
  });

  it('is up to date once every aired episode is watched', () => {
    const airing = { 1: catalog(1, ['2026-02-26', TODAY, '2026-03-12']) };
    expect(progress([current(1)], { catalogs: airing, watches: watched(1, 1, 2) })).toEqual({
      state: 'caughtUp',
      season: 1,
      episode: 2,
      rewatch: false,
    });
    expect(progress([current(1)], { catalogs: airing, watches: watched(1, 1) })).toMatchObject({
      state: 'watching',
      episode: 1,
    });
  });

  it('is finished when everything is watched and nothing more is known to come', () => {
    expect(progress([done(1), done(2)], { catalogs: both })).toMatchObject({ state: 'finished' });
  });

  it.each<[string, Season[], Extra]>([
    ['an episode is announced', [done(1)], { nextAirDate: '2026-09-01' }],
    ['a season is announced', [done(1), season(2, { firstAirDate: '2026-09-01' })], {}],
    ['a season without a date is announced', [done(1), season(2, { firstAirDate: null })], {}],
    ['it aired recently', [done(1)], { catalogs: { 1: catalog(1, ['2026-02-01']) } }],
    ['its air dates are unknown', [done(1)], { catalogs: {} }],
  ])('is only up to date when %s', (_reason, seasons, extra) => {
    const catalogs = { 1: catalog(1, OLD), 2: catalog(2, [null]) };
    expect(progress(seasons, { catalogs, ...extra })).toMatchObject({ state: 'caughtUp' });
  });

  it('stays at the end of a season while the next one is out and not started', () => {
    expect(progress([done(1), season(2)], { catalogs: both })).toEqual({
      state: 'watching',
      season: 1,
      episode: 4,
      rewatch: false,
    });
    expect(progress([done(1), season(2)])).toMatchObject({ season: 1, episode: 4 });
  });

  it.each(['paused', 'dropped'] as const)('tells a %s season and where it was left', (status) => {
    expect(
      progress([done(1), season(2, { status })], { catalogs: both, watches: watched(2, 1, 3) }),
    ).toEqual({ state: status, season: 2, episode: 3, rewatch: false });
  });

  it('follows an open rewatch, but not the intention of one', () => {
    const rewatches = [{ startedAt: '2026-02-01', finishedAt: null }];
    const watches = {
      101: [
        { startedAt: null, finishedAt: '2020-02-01' },
        { startedAt: null, finishedAt: '2026-02-01' },
      ],
      102: [{ startedAt: null, finishedAt: '2020-02-01' }],
      103: [{ startedAt: null, finishedAt: '2026-02-03' }],
      104: [{ startedAt: null, finishedAt: '2020-02-01' }],
    };
    expect(progress([done(1, { rewatches })], { catalogs: both, watches })).toEqual({
      state: 'watching',
      season: 1,
      episode: 3,
      rewatch: true,
    });
    expect(progress([done(1, { wantsRewatch: true })], { catalogs: both })).toMatchObject({
      state: 'finished',
      rewatch: false,
    });
  });

  it('looks for the next episode anywhere in a long season', () => {
    const long = { 1: catalog(1, [...Array<string>(170).fill('2020-01-01'), '2030-01-01']) };
    const all = Array.from({ length: 170 }, (_, index) => index + 1);
    const at = (numbers: number[], skipped: string[] = []) =>
      progress([current(1)], { catalogs: long, watches: watched(1, ...numbers), skipped });
    expect(at(all.slice(0, 160))).toMatchObject({ state: 'watching', episode: 160 });
    expect(at(all.slice(0, 160).filter((number) => number !== 20))).toMatchObject({
      state: 'watching',
      episode: 160,
    });
    expect(at(all.filter((number) => number !== 20))).toMatchObject({
      state: 'watching',
      episode: 170,
    });
    const skipped = all.slice(10, 150).map((number) => String(key(1, number)));
    expect(at(all.slice(0, 10), skipped)).toMatchObject({ state: 'watching', episode: 10 });
    expect(at(all)).toMatchObject({ state: 'caughtUp', episode: 170 });
    const undated = catalog(1, [...Array<string>(60).fill('2030-01-01'), '2020-01-01']);
    expect(progress([current(1)], { catalogs: { 1: undated } })).toMatchObject({
      state: 'watching',
      episode: null,
    });
  });

  it('uses the numbers of the catalog, whatever they start at', () => {
    const episodes = catalog(2, OLD).map((episode) => ({
      ...episode,
      number: episode.number + 61,
    }));
    expect(
      progress([done(1), current(2)], { catalogs: { 2: episodes }, watches: watched(2, 1, 2) }),
    ).toMatchObject({ season: 2, episode: 63 });
  });

  it('has nothing to say of a series not started', () => {
    expect(progress([])).toBeNull();
    expect(progress([season(1), season(2)])).toBeNull();
  });
});

describe('friendProgress with seasons pending review', () => {
  const pending = { pendingReview: true };

  it('says nothing while the last season started is pending review', () => {
    expect(progress([done(1, pending)], { catalogs: both })).toBeNull();
    expect(progress([done(1), done(2, pending)], { catalogs: both })).toBeNull();
    expect(progress([done(1), done(2, pending), season(3)], { catalogs: both })).toBeNull();
    expect(progress([current(1), done(2, pending)], { catalogs: both })).toBeNull();
    expect(progress([current(1, pending)], { catalogs: both })).toBeNull();
    expect(
      progress([
        season(0, { status: 'in_progress' }),
        done(1, { ...pending, rewatches: [{ startedAt: TODAY, finishedAt: null }] }),
      ]),
    ).toBeNull();
  });

  it('tells a later season in progress', () => {
    expect(
      progress([done(1, pending), current(2)], { catalogs: both, watches: watched(2, 1, 2) }),
    ).toEqual({ state: 'watching', season: 2, episode: 2, rewatch: false });
  });

  it('never gives a pending season away by saying that everything is watched', () => {
    const watches = watched(2, 1, 2, 3, 4);
    for (const later of [current(2), done(2)]) {
      expect(progress([done(1, pending), later], { catalogs: both, watches })).toMatchObject({
        state: 'watching',
        season: 2,
        episode: 4,
      });
    }
  });
});

it('reads episodes only for the seasons that need them', () => {
  const plan = (seasons: Season[]) => planFriendProgress(seasons, TODAY)!;
  expect(friendProgressSeasons(plan([done(1), current(2)]))).toEqual([12]);
  expect(friendProgressSeasons(plan([done(1), season(2)]))).toEqual([11, 12]);
  expect(needsEpisodeWatches(plan([done(1), current(2)]))).toBe(true);
  expect(needsEpisodeWatches(plan([done(1), done(2)]))).toBe(false);
});
