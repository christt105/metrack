import { beforeEach, describe, expect, it } from 'vitest';
import {
  IMPORT_APPLY_BATCH_SIZE,
  IMPORT_MAX_EPISODES,
  type ImportItem,
  type ImportOutcome,
} from '@metrack/domain';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { ImportNetwork } from './support/ImportNetwork.js';

const LIGHTHOUSE = {
  tmdbId: 500,
  tvmazeId: 9001,
  imdbId: 'tt9000101',
  tvdbId: 77,
  name: 'Lighthouse Diaries',
  seasons: [3, 2],
};
const HARBOUR = {
  tmdbId: 600,
  tvmazeId: 9002,
  imdbId: null,
  tvdbId: 88,
  name: 'Daily Harbour',
  seasons: [2],
};
const MOVIE = { tmdbId: 700, imdbId: 'tt9000201', title: 'The Quiet Tide' };
const TMDB = 'https://api.themoviedb.org/3';
const TVMAZE = 'https://api.tvmaze.com';

const id = (season: number, number: number) => ImportNetwork.episodeId(500, season, number);
const SEASON_1 = {
  number: 1,
  episodes: [
    { tmdbId: id(1, 1), watchedOn: '2024-01-01' },
    { tmdbId: id(1, 2), watchedOn: '2024-01-02' },
    { tmdbId: id(1, 3), watchedOn: '2024-01-05' },
  ],
};
const SEASON_2 = { number: 2, episodes: [{ tmdbId: id(2, 1), watchedOn: '2024-02-01' }] };
const SERIES: ImportItem = {
  kind: 'series',
  key: 'show',
  tmdbId: 500,
  seasons: [SEASON_1, SEASON_2],
};
const FILM: ImportItem = { kind: 'movie', key: 'film', tmdbId: 700, watchedOn: '2023-03-04' };

let network: ImportNetwork;
let api: TestApi;

beforeEach(async () => {
  network = new ImportNetwork([LIGHTHOUSE, HARBOUR], [MOVIE]);
  api = await createTestApi(network.fetch);
});

const get = (url: string) => api.app.inject({ method: 'GET', url });

/** One request with the titles, and the next ones their pending seasons need; the outcomes added up. */
async function apply(items: ImportItem[]): Promise<ImportOutcome[]> {
  const outcomes = await applyOnce(items);
  for (const [index, outcome] of outcomes.entries()) {
    const item = items.find(({ key }) => key === outcome.key);
    if (outcome.result !== 'partial' || item?.kind !== 'series') continue;
    const seasons = item.seasons.filter((s) => outcome.pendingSeasons?.includes(s.number));
    const [rest] = await apply([{ ...item, seasons }]);
    outcomes[index] = {
      ...rest!,
      result: outcome.error
        ? 'failed'
        : outcome.added > 0 && rest!.result === 'skipped'
          ? 'imported'
          : rest!.result,
      added: outcome.added + rest!.added,
      rejected: outcome.rejected + rest!.rejected,
    };
  }
  return outcomes;
}

async function applyOnce(items: ImportItem[]): Promise<ImportOutcome[]> {
  const response = await api.app.inject({
    method: 'POST',
    url: '/api/import/apply',
    payload: { items },
  });
  expect(response.statusCode, response.body).toBe(200);
  return (response.json() as { outcomes: ImportOutcome[] }).outcomes;
}

async function refused(items: unknown[]): Promise<string> {
  const response = await api.app.inject({
    method: 'POST',
    url: '/api/import/apply',
    payload: { items },
  });
  expect(response.statusCode, response.body).toBe(400);
  return (response.json() as { code: string }).code;
}

const rows = (table: string) => api.db.prepare(`SELECT * FROM ${table}`).all();
const DATA = [
  'movie',
  'movie_entry',
  'series',
  'series_entry',
  'season',
  'season_entry',
  'series_episode_entry',
];
const snapshot = () => JSON.stringify(DATA.map(rows));

async function stored() {
  const series = await api.series.findByTmdbId(500);
  if (!series) throw new Error('The series is not in the library');
  const entry = api.db
    .prepare('SELECT watched, last_activity_at FROM series_episode_entry WHERE series_id = ?')
    .get(series.id) as { watched: string; last_activity_at: string | null } | undefined;
  return {
    series,
    seasons: await api.seasons.listByOrdering(series.id, null),
    watched: JSON.parse(entry?.watched ?? '{}') as Record<string, unknown[]>,
    lastActivityAt: entry?.last_activity_at,
  };
}

describe('the dry run of an import', () => {
  it('matches titles by IMDb and TVmaze ids, falling back to TheTVDB', async () => {
    const refs = [
      'movie:imdb:tt9000201',
      'series:imdb:tt9000101',
      'series:tvmaze:9001',
      'series:tvmaze:9002',
      'series:tvmaze:12345',
    ];
    const response = await get(`/api/import/titles?refs=${refs.join(',')}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({
      titles: [
        {
          ref: refs[0],
          result: 'found',
          tmdbId: 700,
          title: 'The Quiet Tide',
          year: 2019,
          tvmazeId: null,
          tracked: false,
        },
        ...[1, 2].map((i) => ({
          ref: refs[i],
          result: 'found',
          tmdbId: 500,
          title: 'Lighthouse Diaries',
          year: 1981,
          tvmazeId: 9001,
          tracked: false,
        })),
        {
          ref: refs[3],
          result: 'found',
          tmdbId: 600,
          title: 'Daily Harbour',
          year: 1981,
          tvmazeId: 9002,
          tracked: false,
        },
        {
          ref: refs[4],
          result: 'not_found',
          tmdbId: null,
          title: null,
          year: null,
          tvmazeId: null,
          tracked: false,
        },
      ],
    });
  });

  it('tells a service that asks to slow down from one that is down', async () => {
    network.failing.set(`${TVMAZE}/shows/9001`, 429);
    network.failing.set(`${TVMAZE}/shows/9002`, 500);
    const response = await get('/api/import/titles?refs=series:tvmaze:9001,series:tvmaze:9002');
    const { titles } = response.json() as { titles: { result: string }[] };
    expect(titles.map((title) => title.result)).toEqual(['busy', 'unavailable']);
  });

  it('says which movies already have a viewing', async () => {
    await apply([FILM]);
    const response = await get('/api/import/titles?refs=movie:imdb:tt9000201');
    expect(response.json()).toMatchObject({ titles: [{ tracked: true }] });
  });

  it('finds movies by their TMDB id, with what the library has of them', async () => {
    await apply([FILM]);
    const response = await get('/api/import/titles?refs=movie:tmdb:700,movie:tmdb:9');
    expect(response.json()).toMatchObject({
      titles: [
        {
          result: 'found',
          tmdbId: 700,
          title: 'The Quiet Tide',
          tracked: true,
          library: {
            status: 'completed',
            startedAt: '2023-03-04',
            finishedAt: '2023-03-04',
            rating: null,
          },
        },
        { result: 'not_found', tmdbId: null },
      ],
    });
    expect((await get('/api/import/titles?refs=series:tmdb:500')).statusCode).toBe(400);
  });

  it('searches by name only among animated titles', async () => {
    const search = (title: string) =>
      get(`/api/import/search?${new URLSearchParams({ kind: 'series', title })}`);
    expect((await search('Lighthouse')).json()).toMatchObject({
      titles: [{ ref: 'Lighthouse', result: 'found', tmdbId: 500, title: 'Lighthouse Diaries' }],
    });
    expect((await search('Nobody, Knows')).json()).toMatchObject({
      titles: [{ ref: 'Nobody, Knows', result: 'not_found' }],
    });
    expect((await get('/api/import/search?kind=game&title=a')).statusCode).toBe(400);
    expect((await get('/api/import/search?kind=movie')).statusCode).toBe(400);
  });

  it("lists TMDB's own seasons for a user who follows an episode group", async () => {
    await apply([SERIES]);
    api.db.prepare("UPDATE series_entry SET tmdb_episode_group = 'group'").run();
    network.groups.set('group', [[id(2, 1), id(1, 1)]]);
    expect((await get('/api/import/series/500')).json()).toMatchObject({
      title: 'Lighthouse Diaries',
      seasons: [1],
      grouped: true,
    });
    expect((await get('/api/import/series/500?regular=true')).json()).toMatchObject({
      seasons: [1, 2],
      grouped: true,
    });
    const read = async (query: string) =>
      (
        (await get(`/api/import/series/500/episodes?seasons=1${query}`)).json() as {
          episodes: { tmdbId: number }[];
        }
      ).episodes.map(({ tmdbId }) => tmdbId);
    expect(await read('')).toEqual([id(2, 1), id(1, 1)]);
    expect(await read('&regular=true')).toEqual([id(1, 1), id(1, 2), id(1, 3)]);
  });

  it('lists the episodes of both services and what the library has', async () => {
    expect((await get('/api/import/series/500')).json()).toEqual({
      tmdbId: 500,
      title: 'Lighthouse Diaries',
      year: 1981,
      seasons: [1, 2],
      grouped: false,
      library: null,
    });
    const episodes = (await get('/api/import/series/500/episodes?seasons=1,2,3')).json();
    expect(episodes).toMatchObject({ unread: [3] });
    const listed = (episodes as { episodes: unknown[] }).episodes;
    expect(listed).toHaveLength(5);
    expect(listed[0]).toEqual({
      tmdbId: id(1, 1),
      seasonNumber: 1,
      number: 1,
      airDate: '1981-01-01',
      title: 'Part 1',
    });
    const source = (await get('/api/import/tvmaze/9001/episodes')).json();
    expect((source as { episodes: unknown[] }).episodes[0]).toEqual({
      season: 1,
      number: 1,
      title: 'Part 1',
      airDate: '1981-01-01',
    });
    await apply([{ ...SERIES, seasons: [SEASON_2] }]);
    expect((await get('/api/import/series/500')).json()).toMatchObject({
      library: {
        seasons: [
          { number: 1, ownNumber: 1, status: 'planned', startedAt: null, rating: null },
          { number: 2, ownNumber: 2, status: 'in_progress', startedAt: '2024-02-01' },
        ],
        recorded: [String(id(2, 1))],
        skipped: [],
      },
    });
  });

  it('reads titles in English only to compare them', async () => {
    const answer = (await get('/api/import/series/500/episodes?seasons=2')).json();
    expect(answer).toMatchObject({ episodes: [{ title: 'Part 1' }, { title: 'Part 2' }] });
    await apply([SERIES]);
    const catalogs = rows('season_episodes').map((row) => (row as { episodes: string }).episodes);
    expect(catalogs.join()).toContain('"Parte 1"');
    expect(catalogs.join()).not.toContain('"Part 1"');
  });

  it('writes nothing', async () => {
    const before = snapshot();
    await get('/api/import/titles?refs=series:tvmaze:9001,movie:imdb:tt9000201');
    await get('/api/import/series/500');
    await get('/api/import/series/500/episodes?seasons=1,2');
    await get('/api/import/tvmaze/9001/episodes');
    expect(snapshot()).toBe(before);
  });

  it('refuses malformed questions', async () => {
    for (const url of [
      '/api/import/titles',
      '/api/import/titles?refs=series:tvmaze:abc',
      '/api/import/titles?refs=movie:tvmaze:1',
      `/api/import/titles?refs=${[1, 2, 3, 4, 5, 6].map((n) => `series:tvmaze:${n}`).join(',')}`,
      '/api/import/series/500/episodes?seasons=1,2,3,4,5',
      '/api/import/series/500/episodes?seasons=x',
      '/api/import/series/abc',
    ]) {
      expect((await get(url)).statusCode, url).toBe(400);
    }
    expect((await get('/api/import/series/999')).statusCode).toBe(404);
    expect((await get('/api/import/tvmaze/999/episodes')).statusCode).toBe(404);
  });

  it('says which seasons TMDB answers with too much to read', async () => {
    network.oversized.add('500/1');
    const answer = (await get('/api/import/series/500/episodes?seasons=1,2')).json();
    expect(answer).toMatchObject({ unread: [1], large: [1] });
    expect((answer as { episodes: unknown[] }).episodes).toHaveLength(2);
  });

  it('reads a season that is too large a few episodes at a time, in English', async () => {
    network = new ImportNetwork([{ ...LIGHTHOUSE, seasons: [20] }]);
    api = await createTestApi(network.fetch);
    network.oversized.add('500/1');
    const part = async (from: number) =>
      (await get(`/api/import/series/500/seasons/1/episodes?from=${from}`)).json() as {
        episodes: { tmdbId: number; title: string }[];
        next: number | null;
      };
    const first = await part(1);
    expect(first.episodes[0]).toEqual({
      tmdbId: id(1, 1),
      seasonNumber: 1,
      number: 1,
      airDate: ImportNetwork.airDate(1, 1),
      title: 'Part 1',
    });
    const second = await part(first.next!);
    expect(second.next).toBeNull();
    expect([...first.episodes, ...second.episodes].map((e) => e.tmdbId)).toEqual(
      Array.from({ length: 20 }, (_, i) => id(1, i + 1)),
    );
  });

  it('answers 404 when that season has a hole, and 503 when TMDB asks to slow down', async () => {
    const url = '/api/import/series/500/seasons/1/episodes';
    network.failing.set(`${TMDB}/tv/500/season/1/episode/2`, 404);
    expect((await get(url)).statusCode).toBe(404);
    network.failing.set(`${TMDB}/tv/500/season/1/episode/2`, 429);
    expect((await get(url)).json()).toMatchObject({ code: 'source_busy' });
    expect((await get(`${url}?from=4`)).statusCode).toBe(404);
    expect((await get('/api/import/series/500/seasons/9/episodes')).statusCode).toBe(404);
  });

  it('answers 502 when TMDB fails', async () => {
    network.failing.set(`${TMDB}/tv/500/season/2`, 500);
    const response = await get('/api/import/series/500/episodes?seasons=1,2');
    expect(response.statusCode).toBe(502);
    expect(response.json()).toMatchObject({ code: 'source_unavailable' });
  });

  it('answers 503 when TVmaze asks to slow down', async () => {
    network.failing.set(`${TVMAZE}/shows/9001/episodes`, 429);
    const response = await get('/api/import/tvmaze/9001/episodes');
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'source_busy' });
  });
});

describe('applying an import', () => {
  it('adds a series with its seasons, statuses and the real days', async () => {
    expect(await apply([SERIES])).toEqual([
      { key: 'show', result: 'imported', added: 4, rejected: 0 },
    ]);
    const { series, seasons, watched, lastActivityAt } = await stored();
    expect(series).toMatchObject({ title: 'Lighthouse Diaries', follow: false });
    expect(
      seasons.map(({ number, status, startedAt, finishedAt, watchedCount }) => ({
        number,
        status,
        startedAt,
        finishedAt,
        watchedCount,
      })),
    ).toEqual([
      {
        number: 1,
        status: 'completed',
        startedAt: '2024-01-01',
        finishedAt: '2024-01-05',
        watchedCount: 3,
      },
      {
        number: 2,
        status: 'in_progress',
        startedAt: '2024-02-01',
        finishedAt: null,
        watchedCount: 1,
      },
    ]);
    expect(watched[String(id(1, 2))]).toEqual([
      { startedAt: '2024-01-02', finishedAt: '2024-01-02' },
    ]);
    expect(lastActivityAt).toBe('2024-02-01T00:00:00.000Z');
  });

  it('adds a movie completed on the day it was watched', async () => {
    expect(await apply([FILM])).toEqual([
      { key: 'film', result: 'imported', added: 1, rejected: 0 },
    ]);
    expect(await api.movies.findByTmdbId(700)).toMatchObject({
      title: 'The Quiet Tide',
      status: 'completed',
      startedAt: '2023-03-04',
      finishedAt: '2023-03-04',
    });
  });

  it('writes nothing the second time', async () => {
    await apply([SERIES, FILM]);
    const before = snapshot();
    const calls = network.calls.length;
    expect(await apply([SERIES, FILM])).toEqual([
      { key: 'show', result: 'skipped', added: 0, rejected: 0 },
      { key: 'film', result: 'skipped', added: 0, rejected: 0 },
    ]);
    expect(snapshot()).toBe(before);
    expect(network.calls).toHaveLength(calls);
  });

  it('keeps the dates, status, rating and review the user has', async () => {
    await apply([{ ...SERIES, seasons: [{ number: 1, episodes: SEASON_1.episodes.slice(0, 1) }] }]);
    const own = (await stored()).seasons[0]!;
    await api.seasons.update(own.id, {
      status: 'paused',
      startedAt: '2020-02-02',
      rating: 8,
      review: 'Mine',
    });
    const moved = SEASON_1.episodes.map((episode) => ({ ...episode, watchedOn: '2025-05-05' }));
    expect(await apply([{ ...SERIES, seasons: [{ number: 1, episodes: moved }] }])).toMatchObject([
      { result: 'imported', added: 2 },
    ]);
    const after = await stored();
    expect(after.seasons[0]).toMatchObject({
      status: 'paused',
      startedAt: '2020-02-02',
      rating: 8,
      review: 'Mine',
    });
    expect(after.watched[String(id(1, 1))]).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-01-01' },
    ]);
  });

  it('only touches a movie that is still planned', async () => {
    await apply([FILM]);
    const movie = (await api.movies.findByTmdbId(700))!;
    await api.movies.update(movie.id, { status: 'dropped', rating: 3, finishedAt: null });
    expect(await apply([{ ...FILM, watchedOn: '2022-01-01' }])).toMatchObject([
      { result: 'skipped' },
    ]);
    expect(await api.movies.get(movie.id)).toMatchObject({
      status: 'dropped',
      startedAt: '2023-03-04',
    });
    await api.movies.update(movie.id, { status: 'planned', startedAt: null, finishedAt: null });
    expect(await apply([FILM])).toMatchObject([{ result: 'imported' }]);
    expect(await api.movies.get(movie.id)).toMatchObject({
      status: 'completed',
      finishedAt: '2023-03-04',
      rating: 3,
    });
  });

  it('refuses episodes that are not in their season on TMDB', async () => {
    const wrong = { tmdbId: 123, watchedOn: '2024-01-01' };
    const outcomes = await apply([
      {
        ...SERIES,
        seasons: [
          { number: 1, episodes: [...SEASON_1.episodes.slice(0, 1), wrong] },
          { number: 2, episodes: SEASON_1.episodes.slice(1, 2) },
          { number: 9, episodes: [wrong] },
        ],
      },
    ]);
    expect(outcomes).toEqual([{ key: 'show', result: 'imported', added: 1, rejected: 3 }]);
    expect(Object.keys((await stored()).watched)).toEqual([String(id(1, 1))]);
  });

  it('leaves no trace in the feed, the review reminders or the release alerts', async () => {
    await apply([SERIES, FILM]);
    expect(rows('activity')).toEqual([]);
    expect(rows('review_reminder')).toEqual([]);
    expect(rows('image')).toEqual([]);
    const { seasons } = await stored();
    expect(seasons.some((season) => season.pendingReview)).toBe(false);
    expect((await api.movies.findByTmdbId(700))?.pendingReview).toBe(false);
  });

  it('goes on with the other titles when TMDB does not have one', async () => {
    const outcomes = await apply([{ ...FILM, key: 'none', tmdbId: 1 }, FILM]);
    expect(outcomes.map((outcome) => outcome.result)).toEqual(['failed', 'imported']);
    network.failing.set(`${TMDB}/tv/500/season/1`, 500);
    expect(await apply([SERIES])).toMatchObject([{ result: 'failed', added: 1 }]);
    network.failing.clear();
    expect(await apply([SERIES])).toMatchObject([{ result: 'imported', added: 3 }]);
  });

  it('writes only for the signed-in user', async () => {
    const scope = new AsyncUserScope();
    let users: SqliteUserRepository | undefined;
    api = await createTestApi(network.fetch, {
      scope,
      authenticator: { userFor: async (headers) => users?.get(Number(headers.get('x-test-user'))) },
      extend: ({ db }) => {
        users = new SqliteUserRepository(db);
        return {};
      },
    });
    api.db
      .prepare("INSERT INTO user (id, name, role, created_at) VALUES (2, 'Ana', 'normal', ?)")
      .run('2026-01-01T00:00:00.000Z');
    const send = (user: string) =>
      api.app.inject({
        method: 'POST',
        url: '/api/import/apply',
        headers: { 'x-test-user': user },
        payload: { items: [SERIES, FILM] },
      });
    expect((await send('2')).statusCode).toBe(200);
    const owners = (table: string) =>
      rows(table).map((row) => (row as { user_id: number }).user_id);
    const entries = ['movie_entry', 'series_entry', 'season_entry', 'series_episode_entry'];
    for (const table of entries) expect(new Set(owners(table)), table).toEqual(new Set([2]));
    const seen = await api.app.inject({
      method: 'GET',
      url: '/api/import/series/500',
      headers: { 'x-test-user': '1' },
    });
    expect(seen.json()).toMatchObject({ library: null });
    const response = await send('1');
    expect(response.json()).toMatchObject({
      outcomes: [
        { result: 'imported', added: 4 },
        { result: 'imported', added: 1 },
      ],
    });
    for (const table of entries) expect(new Set(owners(table)), table).toEqual(new Set([1, 2]));
    expect(rows('series')).toHaveLength(1);
    expect(rows('season')).toHaveLength(2);
    expect(rows('movie')).toHaveLength(1);
  });

  describe('with the status, dates and rating of the history', () => {
    const done = {
      status: 'completed',
      startedOn: '2021-01-01',
      finishedOn: '2021-02-01',
      rating: 6,
    } as const;
    const blank = { startedOn: null, finishedOn: null, rating: null };
    const undated = SEASON_1.episodes.map(({ tmdbId }) => ({ tmdbId, watchedOn: null }));
    const LIST: ImportItem = {
      ...SERIES,
      seasons: [
        { number: 1, episodes: undated, tracking: done },
        { number: 2, episodes: [], tracking: { ...blank, status: 'paused', rating: 3 } },
      ],
    };
    const RATED: ImportItem = { ...FILM, watchedOn: null, tracking: done };

    it('writes them on the seasons and the movie', async () => {
      expect(await apply([LIST, RATED])).toEqual([
        { key: 'show', result: 'imported', added: 3, changed: true, rejected: 0 },
        { key: 'film', result: 'imported', added: 1, rejected: 0 },
      ]);
      const { seasons, watched, lastActivityAt } = await stored();
      expect(seasons[0]).toMatchObject({
        status: 'completed',
        startedAt: '2021-01-01',
        finishedAt: '2021-02-01',
        rating: 6,
        watchedCount: 3,
      });
      expect(seasons[1]).toMatchObject({ status: 'paused', startedAt: null, rating: 3 });
      expect(watched).toEqual({ [id(1, 1)]: [], [id(1, 2)]: [], [id(1, 3)]: [] });
      expect(lastActivityAt).toBe('2021-02-01T00:00:00.000Z');
      expect(await api.movies.findByTmdbId(700)).toMatchObject({
        status: 'completed',
        startedAt: '2021-01-01',
        finishedAt: '2021-02-01',
        rating: 6,
      });
      for (const table of ['activity', 'review_reminder', 'image']) {
        expect(rows(table), table).toEqual([]);
      }
      expect(seasons.some((season) => season.pendingReview)).toBe(false);
    });

    it('writes nothing the second time', async () => {
      await apply([LIST, RATED]);
      const before = snapshot();
      const calls = network.calls.length;
      expect((await apply([LIST, RATED])).map(({ result }) => result)).toEqual([
        'skipped',
        'skipped',
      ]);
      expect(snapshot()).toBe(before);
      expect(network.calls).toHaveLength(calls);
    });

    it('adds a planned series and movie with nothing watched', async () => {
      const planned = { ...blank, status: 'planned' } as const;
      const items: ImportItem[] = [
        { ...SERIES, seasons: [{ number: 2, episodes: [], tracking: planned }] },
        { ...FILM, watchedOn: null, tracking: planned },
      ];
      expect(await apply(items)).toEqual([
        { key: 'show', result: 'imported', added: 0, changed: true, rejected: 0 },
        { key: 'film', result: 'imported', added: 0, changed: true, rejected: 0 },
      ]);
      expect((await stored()).seasons.map(({ status }) => status)).toEqual(['planned', 'planned']);
      expect((await api.movies.findByTmdbId(700))?.status).toBe('planned');
      expect((await apply(items)).map(({ result }) => result)).toEqual(['skipped', 'skipped']);
    });

    it('keeps what the user has and fills in only what is missing', async () => {
      await apply([LIST, RATED]);
      const [first, second] = (await stored()).seasons;
      const own = { status: 'dropped', startedAt: '2019-01-01', finishedAt: null } as const;
      await api.seasons.update(first!.id, { ...own, rating: 1, review: 'Mine' });
      await api.seasons.update(second!.id, { status: 'in_progress', rating: null });
      const film = (await api.movies.findByTmdbId(700))!;
      await api.movies.update(film.id, { rating: 2, review: 'Mine too', startedAt: null });
      expect(await apply([LIST, RATED])).toMatchObject([
        { result: 'imported', added: 0, changed: true },
        { result: 'imported', added: 0, changed: true },
      ]);
      const { seasons } = await stored();
      expect(seasons[0]).toMatchObject({ ...own, rating: 1, review: 'Mine' });
      expect(seasons[1]).toMatchObject({ status: 'in_progress', rating: 3 });
      expect(await api.movies.findByTmdbId(700)).toMatchObject({
        rating: 2,
        review: 'Mine too',
        startedAt: '2021-01-01',
      });
    });

    it('refuses ratings, statuses and dates that cannot be', async () => {
      const tracked = (over: object) => ({ ...FILM, tracking: { ...done, ...over } });
      expect(await refused([tracked({ rating: 8 })])).toBe('validation_error');
      expect(await refused([tracked({ rating: 0 })])).toBe('validation_error');
      expect(await refused([tracked({ status: 'watching' })])).toBe('validation_error');
      expect(await refused([tracked({ startedOn: '2024-00-00' })])).toBe('invalid_date');
      expect(await refused([tracked({ finishedOn: '2999-01-01' })])).toBe('future_date');
      expect(await refused([tracked({ startedOn: '2022-01-01' })])).toBe('invalid_dates');
      const season = { number: 1, episodes: [], tracking: { ...done, startedOn: '2022-01-01' } };
      expect(await refused([{ ...SERIES, seasons: [season] }])).toBe('invalid_dates');
    });
  });

  it('checks everything the browser sends', async () => {
    expect(await refused([])).toBe('invalid_batch');
    const many = Array.from({ length: IMPORT_APPLY_BATCH_SIZE + 1 }, (_, i) => ({
      ...FILM,
      key: `k${i}`,
    }));
    expect(await refused(many)).toBe('invalid_batch');
    expect(await refused([FILM, FILM])).toBe('invalid_batch');
    expect(await refused([{ ...FILM, watchedOn: '2024-02-30' }])).toBe('invalid_date');
    expect(await refused([{ ...FILM, watchedOn: '2999-01-01' }])).toBe('future_date');
    expect(await refused([{ ...FILM, watchedOn: 'today' }])).toBe('validation_error');
    expect(await refused([{ ...FILM, tmdbId: 0 }])).toBe('validation_error');
    expect(await refused([{ ...FILM, rating: 10 }])).toBe('validation_error');
    expect(await refused([{ ...SERIES, seasons: [{ number: 0, episodes: [] }] }])).toBe(
      'validation_error',
    );
    const episodes = Array.from({ length: IMPORT_MAX_EPISODES + 1 }, (_, i) => ({
      tmdbId: i + 1,
      watchedOn: null,
    }));
    expect(await refused([{ ...SERIES, seasons: [{ number: 1, episodes }] }])).toBe(
      'invalid_batch',
    );
    expect(rows('movie')).toEqual([]);
    expect(rows('series')).toEqual([]);
  });

  it('answers 501 without TMDB', async () => {
    api = await createTestApi(network.fetch, { extend: () => ({ imports: undefined }) });
    expect((await get('/api/import/series/500')).statusCode).toBe(501);
    const health = (await get('/api/health')).json() as { features: { imports: boolean } };
    expect(health.features.imports).toBe(false);
  });
});
