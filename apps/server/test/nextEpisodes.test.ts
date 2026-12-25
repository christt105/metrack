import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EpisodeOperation, MediaStatus, NextEpisodesResponse, Viewing } from '@metrack/domain';
import type { FetchFn } from '../src/http/FetchFn.js';
import { PremiereReopener } from '../src/seasons/PremiereReopener.js';
import { SqliteSeasonEpisodesRepository } from '../src/storage/sqlite/SqliteSeasonEpisodesRepository.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';

let api: TestApi;
const fetched: string[] = [];

const fetchFn = (async (url: string | URL | Request) => {
  fetched.push(String(url));
  return new Response('missing', { status: 404 });
}) as FetchFn;

beforeEach(async () => {
  fetched.length = 0;
  api = await createTestApi(fetchFn);
});

interface SeasonSpec {
  number: number;
  status: MediaStatus;
  episodes?: { id: number; airDate: string | null }[];
  watchedCount?: number;
  skippedCount?: number;
  episodeCount?: number | null;
  rewatches?: Viewing[];
}

interface ShowSpec {
  title: string;
  seasons: SeasonSpec[];
  watches?: Record<string, Viewing[]>;
  skipped?: string[];
  lastActivityAt?: string | null;
  userId?: number;
}

const day = (date: string): Viewing => ({ startedAt: date, finishedAt: date });

function addShow(spec: ShowSpec): { seriesId: number; seasonIds: number[] } {
  const userId = spec.userId ?? 1;
  const seriesId = Number(
    api.db
      .prepare('INSERT INTO series (tmdb_id, title) VALUES (?, ?)')
      .run(Math.floor(Math.random() * 1e9), spec.title).lastInsertRowid,
  );
  api.db
    .prepare('INSERT INTO series_entry (user_id, series_id) VALUES (?, ?)')
    .run(userId, seriesId);
  const seasonIds = spec.seasons.map((season) => {
    const id = Number(
      api.db
        .prepare(
          'INSERT INTO season (series_id, number, tmdb_season_number, episode_count) VALUES (?, ?, ?, ?)',
        )
        .run(
          seriesId,
          season.number,
          season.number,
          season.episodeCount ?? season.episodes?.length ?? 4,
        ).lastInsertRowid,
    );
    api.db
      .prepare(
        'INSERT INTO season_entry (user_id, season_id, status, watched_count, skipped_count, rewatches) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        userId,
        id,
        season.status,
        season.watchedCount ?? 0,
        season.skippedCount ?? 0,
        JSON.stringify(season.rewatches ?? []),
      );
    if (season.episodes) {
      api.db
        .prepare(
          "INSERT INTO season_episodes (season_id, episodes, source, fetched_at, complete) VALUES (?, ?, 'tmdb', ?, 1)",
        )
        .run(
          id,
          JSON.stringify(
            season.episodes.map((e, index) => ({
              number: index + 1,
              title: `Episode ${index + 1}`,
              airDate: e.airDate,
              runtime: 24,
              tmdbId: e.id,
              overview: null,
              stillPath: `/s${e.id}.jpg`,
            })),
          ),
          '2026-03-01T00:00:00.000Z',
        );
    }
    return id;
  });
  if (spec.watches || spec.skipped || spec.lastActivityAt !== undefined) {
    api.db
      .prepare(
        'INSERT INTO series_episode_entry (user_id, series_id, watched, skipped, last_activity_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(
        userId,
        seriesId,
        JSON.stringify(spec.watches ?? {}),
        JSON.stringify(spec.skipped ?? []),
        spec.lastActivityAt ?? null,
      );
  }
  return { seriesId, seasonIds };
}

const aired = (...ids: number[]) => ids.map((id) => ({ id, airDate: '2026-01-01' }));

async function next(query = '', headers: Record<string, string> = {}) {
  const response = await api.app.inject({ method: 'GET', url: `/api/next${query}`, headers });
  return { status: response.statusCode, body: response.json<NextEpisodesResponse>() };
}

const titles = (body: NextEpisodesResponse) => body.rows.map((row) => row.series.title);

describe('GET /api/next', () => {
  it('answers with the next episode of a series in progress, from the stored catalog', async () => {
    const { seriesId, seasonIds } = addShow({
      title: 'Alpha',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(11, 12, 13), watchedCount: 1 }],
      watches: { '11': [day('2026-02-01')] },
      lastActivityAt: '2026-03-01T10:00:00.000Z',
    });
    const { status, body } = await next();
    expect(status).toBe(200);
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({
      series: { id: seriesId, title: 'Alpha' },
      season: { id: seasonIds[0], number: 1 },
      episode: { number: 2, key: '12', title: 'Episode 2', stillPath: '/s12.jpg', runtime: 24 },
      source: 'tmdb',
      availability: 'ready',
      labels: [],
      progress: { watched: 1, total: 3, skipped: 0, rewatch: false },
      lastActivityAt: '2026-03-01T10:00:00.000Z',
    });
    expect(fetched).toEqual([]);
  });

  it('carries the filler classification once it is stored', async () => {
    const { seasonIds } = addShow({
      title: 'Alpha',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(11, 12) }],
    });
    api.db
      .prepare('INSERT INTO season_filler (season_id, slug, categories) VALUES (?, ?, ?)')
      .run(seasonIds[0] ?? 0, 'alpha', JSON.stringify({ '11': 'filler' }));
    expect((await next()).body.rows[0]?.episode.filler).toBe('filler');
  });

  it('shows an unaired next episode as airing and a season without catalog by number', async () => {
    addShow({
      title: 'Airing',
      seasons: [
        {
          number: 1,
          status: 'in_progress',
          episodes: [
            { id: 21, airDate: '2026-01-01' },
            { id: 22, airDate: '2026-03-20' },
          ],
          watchedCount: 1,
        },
      ],
      watches: { '21': [day('2026-02-01')] },
    });
    addShow({
      title: 'Bare',
      seasons: [{ number: 4, status: 'in_progress', watchedCount: 6, episodeCount: 12 }],
    });
    const { body } = await next();
    const byTitle = Object.fromEntries(body.rows.map((row) => [row.series.title, row]));
    expect(byTitle['Airing']).toMatchObject({
      availability: 'airs',
      airsOn: '2026-03-20',
      episode: { number: 2 },
    });
    expect(byTitle['Bare']).toMatchObject({
      source: 'numbers',
      episode: { number: 7, key: null },
      progress: { watched: 6, total: 12 },
    });
  });

  it('offers the next season of a completed one, and leaves out paused, dropped and finished series', async () => {
    addShow({
      title: 'New season',
      seasons: [
        { number: 1, status: 'completed', episodes: aired(31, 32), watchedCount: 2 },
        { number: 2, status: 'planned', episodes: aired(41, 42) },
      ],
    });
    addShow({ title: 'Paused', seasons: [{ number: 1, status: 'paused', episodes: aired(51) }] });
    addShow({ title: 'Dropped', seasons: [{ number: 1, status: 'dropped', episodes: aired(61) }] });
    addShow({ title: 'Done', seasons: [{ number: 1, status: 'completed', episodes: aired(71) }] });
    addShow({
      title: 'Caught up',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(81), watchedCount: 1 }],
      watches: { '81': [day('2026-02-01')] },
    });
    const { body } = await next();
    expect(titles(body)).toEqual(['New season']);
    expect(body.rows[0]).toMatchObject({
      season: { number: 2 },
      labels: ['newSeason'],
      episode: { number: 1 },
    });
  });

  it('puts a rewatch in progress first among the seasons, labelled', async () => {
    addShow({
      title: 'Again',
      seasons: [
        {
          number: 1,
          status: 'completed',
          episodes: aired(91, 92),
          watchedCount: 2,
          rewatches: [{ startedAt: '2026-03-01', finishedAt: null }],
        },
      ],
      watches: { '91': [day('2026-01-05'), day('2026-03-02')], '92': [day('2026-01-06')] },
    });
    const { body } = await next();
    expect(body.rows[0]).toMatchObject({
      labels: ['rewatch'],
      episode: { number: 2 },
      progress: { watched: 1, total: 2, rewatch: true },
    });
  });

  it('sorts by the day of the latest activity or viewing, then by the full last activity', async () => {
    let id = 1000;
    const show = (title: string, lastActivityAt: string | null, viewed: string | null) => {
      id += 2;
      addShow({
        title,
        seasons: [{ number: 1, status: 'in_progress', episodes: aired(id, id + 1) }],
        watches: viewed ? { [String(id)]: [day(viewed)] } : {},
        lastActivityAt,
      });
    };
    show('Old activity', '2026-03-01T08:00:00.000Z', '2026-03-01');
    show('New activity', '2026-03-04T09:00:00.000Z', '2026-02-01');
    show('Viewed March', null, '2026-03-02');
    show('Viewed January', null, '2026-01-02');
    show('Never', null, null);
    expect(titles((await next()).body)).toEqual([
      'New activity',
      'Viewed March',
      'Old activity',
      'Viewed January',
      'Never',
    ]);
  });

  it('narrows to one series, or to nothing when nothing is next for it', async () => {
    const wanted = addShow({
      title: 'Wanted',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(101) }],
    });
    addShow({
      title: 'Other',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(102) }],
    });
    const done = addShow({ title: 'Done', seasons: [{ number: 1, status: 'completed' }] });
    expect(titles((await next(`?series=${wanted.seriesId}`)).body)).toEqual(['Wanted']);
    expect((await next(`?series=${done.seriesId}`)).body.rows).toEqual([]);
    expect((await next('?series=99999')).body.rows).toEqual([]);
    expect((await next('?series=abc')).status).toBe(400);
  });

  it('only sees the series of the user it acts for', async () => {
    await new SqliteUserRepository(api.db).create({ name: 'Friend', email: null });
    const theirs = addShow({
      title: 'Theirs',
      userId: 2,
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(111) }],
    });
    addShow({
      title: 'Mine',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(112) }],
    });
    expect(titles((await next()).body)).toEqual(['Mine']);
    expect((await next(`?series=${theirs.seriesId}`)).body.rows).toEqual([]);
  });

  it('can be read with a read-only token', async () => {
    addShow({
      title: 'Mine',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(121) }],
    });
    const { secret } = await api.tokens.create(1, {
      name: 'reader',
      scope: 'read',
      expiresInDays: null,
    });
    const { status, body } = await next('', { authorization: `Bearer ${secret}` });
    expect(status).toBe(200);
    expect(titles(body)).toEqual(['Mine']);
  });

  it('reads only the candidate series: the cost does not grow with the series that are not next', async () => {
    const count = async () => {
      const spy = vi.spyOn(api.db, 'prepare');
      await next();
      const calls = spy.mock.calls.length;
      spy.mockRestore();
      return calls;
    };
    for (let i = 0; i < 3; i += 1) {
      addShow({
        title: `Active ${i}`,
        seasons: [{ number: 1, status: 'in_progress', episodes: aired(200 + i * 2, 201 + i * 2) }],
      });
    }
    addShow({
      title: 'Finished',
      seasons: [{ number: 1, status: 'completed', episodes: aired(299) }],
    });
    const before = await count();
    for (let i = 0; i < 20; i += 1) {
      addShow({
        title: `Idle ${i}`,
        seasons: [
          { number: 1, status: i % 2 === 0 ? 'completed' : 'paused', episodes: aired(300 + i) },
        ],
        watches: { [String(300 + i)]: [day('2026-01-01')] },
      });
    }
    expect(await count()).toBe(before);
    expect(before).toBeLessThanOrEqual(3 + 3 * 3 + 2);
    expect(fetched).toEqual([]);
  });
});

describe('last_activity_at', () => {
  async function patch(seasonId: number, body: EpisodeOperation) {
    return api.app.inject({
      method: 'PATCH',
      url: `/api/seasons/${seasonId}/episodes`,
      payload: body,
    });
  }
  const activity = (seriesId: number) =>
    (
      api.db
        .prepare('SELECT last_activity_at FROM series_episode_entry WHERE series_id = ?')
        .get(seriesId) as { last_activity_at: string | null } | undefined
    )?.last_activity_at;

  it('is written when an episode is marked or skipped, and moves the series to the top', async () => {
    const first = addShow({
      title: 'First',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(401, 402, 403) }],
    });
    const second = addShow({
      title: 'Second',
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(411, 412, 413) }],
      lastActivityAt: '2026-03-04T00:00:00.000Z',
    });
    expect(titles((await next()).body)).toEqual(['Second', 'First']);
    expect(
      (await patch(first.seasonIds[0] ?? 0, { op: 'mark', keys: ['401'], date: '2026-03-05' }))
        .statusCode,
    ).toBe(200);
    expect(activity(first.seriesId)).toBe('2026-03-05T12:00:00.000Z');
    expect(titles((await next()).body)).toEqual(['First', 'Second']);
    expect((await patch(second.seasonIds[0] ?? 0, { op: 'skip', keys: ['412'] })).statusCode).toBe(
      200,
    );
    expect(activity(second.seriesId)).toBe('2026-03-05T12:00:00.000Z');
  });
});

describe('the season after a completed one', () => {
  const patch = (seasonId: number, body: EpisodeOperation) =>
    api.app.inject({ method: 'PATCH', url: `/api/seasons/${seasonId}/episodes`, payload: body });
  const season = (id: number) =>
    api.db
      .prepare('SELECT status, started_at, finished_at FROM season_entry WHERE season_id = ?')
      .get(id) as { status: string; started_at: string | null; finished_at: string | null };

  it('offers its first episode once the last one is marked, and the check starts it today', async () => {
    const { seasonIds } = addShow({
      title: 'Two seasons',
      seasons: [
        { number: 1, status: 'in_progress', episodes: aired(501, 502), watchedCount: 1 },
        { number: 2, status: 'planned', episodes: aired(511, 512) },
      ],
      watches: { '501': [day('2026-02-01')] },
    });
    const [first = 0, second = 0] = seasonIds;
    expect((await patch(first, { op: 'mark', keys: ['502'], date: '2026-03-05' })).statusCode).toBe(
      200,
    );
    expect(season(first).status).toBe('completed');
    expect(season(second)).toEqual({ status: 'planned', started_at: null, finished_at: null });
    const { body } = await next();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({
      season: { id: second, number: 2 },
      episode: { number: 1, key: '511' },
      labels: ['newSeason'],
      availability: 'ready',
    });

    expect(
      (await patch(second, { op: 'mark', keys: ['511'], date: '2026-03-05' })).statusCode,
    ).toBe(200);
    expect(season(second)).toEqual({
      status: 'in_progress',
      started_at: '2026-03-05',
      finished_at: null,
    });
    const after = (await next()).body;
    expect(after.rows[0]).toMatchObject({
      season: { number: 2 },
      episode: { number: 2 },
      labels: [],
    });
  });

  it('announces a next season that has not aired, and leaves the series out once nothing is left', async () => {
    addShow({
      title: 'Announced',
      seasons: [
        { number: 1, status: 'completed', episodes: aired(521), watchedCount: 1 },
        {
          number: 2,
          status: 'planned',
          episodes: [
            { id: 531, airDate: '2026-06-01' },
            { id: 532, airDate: '2026-06-08' },
          ],
        },
      ],
    });
    addShow({
      title: 'Nothing next',
      seasons: [{ number: 1, status: 'completed', episodes: aired(541), watchedCount: 1 }],
    });
    const { body } = await next();
    expect(titles(body)).toEqual(['Announced']);
    expect(body.rows[0]).toMatchObject({
      availability: 'premieres',
      airsOn: '2026-06-01',
      season: { number: 2 },
      labels: ['newSeason'],
    });
  });
});

describe('a completed season with episodes yet to air', () => {
  const upcoming = (ids: number[], airDate: string | null) => [
    ...aired(...ids),
    { id: (ids.at(-1) ?? 0) + 1, airDate },
  ];
  const watched = (...ids: number[]) =>
    Object.fromEntries(ids.map((id) => [String(id), [day('2026-02-01')]]));
  const returning = (
    title: string,
    base: number,
    airDate: string | null,
    extra: Partial<ShowSpec> = {},
  ) =>
    addShow({
      title,
      seasons: [
        {
          number: 1,
          status: 'completed',
          episodes: upcoming([base, base + 1], airDate),
          watchedCount: 2,
        },
      ],
      watches: watched(base, base + 1),
      ...extra,
    });

  it('shows the next episode yet to air with its date, without writing the status', async () => {
    const { seriesId, seasonIds } = returning('Back', 800, '2026-04-09');
    const { body } = await next();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({
      series: { id: seriesId },
      season: { id: seasonIds[0], number: 1 },
      episode: { number: 3, key: '802' },
      availability: 'airs',
      airsOn: '2026-04-09',
      group: 'waiting',
      labels: [],
      progress: { watched: 2, total: 3, skipped: 0, rewatch: false },
    });
    expect(
      api.db.prepare('SELECT status FROM season_entry WHERE season_id = ?').get(seasonIds[0] ?? 0),
    ).toEqual({ status: 'completed' });
    expect(titles((await next(`?series=${seriesId}`)).body)).toEqual(['Back']);
  });

  it('offers only the upcoming episode when the completed season records no episode', async () => {
    addShow({
      title: 'Marked whole',
      seasons: [{ number: 1, status: 'completed', episodes: upcoming([810, 811], '2026-04-09') }],
    });
    expect((await next()).body.rows[0]).toMatchObject({
      episode: { number: 3 },
      availability: 'airs',
      progress: { watched: 2, total: 3 },
    });
  });

  it('leaves out undated, skipped and already watched episodes', async () => {
    returning('Undated', 820, null);
    returning('Skipped', 830, '2026-04-09', { skipped: ['832'] });
    returning('Seen early', 840, '2026-04-09', { watches: watched(840, 841, 842) });
    expect((await next()).body.rows).toEqual([]);
  });

  it('loses to a season in progress and to a season that is next', async () => {
    addShow({
      title: 'In progress',
      seasons: [
        { number: 1, status: 'completed', episodes: upcoming([850], '2026-04-09') },
        { number: 2, status: 'in_progress', episodes: aired(860, 861) },
      ],
    });
    addShow({
      title: 'Next season',
      seasons: [
        { number: 1, status: 'completed', episodes: upcoming([870], '2026-04-09') },
        { number: 2, status: 'planned', episodes: aired(880) },
      ],
    });
    const { body } = await next();
    const seasons = Object.fromEntries(
      body.rows.map((row) => [row.series.title, row.season.number]),
    );
    expect(seasons).toEqual({ 'In progress': 2, 'Next season': 2 });
  });

  it('leaves out a series whose later season is dropped or paused', async () => {
    for (const [status, base] of [
      ['dropped', 890],
      ['paused', 900],
    ] as const) {
      addShow({
        title: status,
        seasons: [
          { number: 1, status: 'completed', episodes: upcoming([base], '2026-04-09') },
          { number: 2, status, episodes: aired(base + 5) },
        ],
      });
    }
    expect((await next()).body.rows).toEqual([]);
  });

  it('only looks into the catalogs of the series that a returning season could bring back', async () => {
    const back = returning('Back', 940, '2026-04-09');
    const other = returning('Other', 950, '2026-04-09');
    const current = addShow({
      title: 'Current',
      seasons: [
        { number: 1, status: 'completed', episodes: upcoming([960], '2026-04-09') },
        { number: 2, status: 'in_progress', episodes: aired(965) },
      ],
    });
    const spy = vi.spyOn(api.seasons, 'listAwaitingIds');

    expect(titles((await next(`?series=${back.seriesId}`)).body)).toEqual(['Back']);
    expect(spy.mock.calls).toEqual([[back.seasonIds, '2026-03-05']]);

    spy.mockClear();
    expect(titles((await next(`?series=${current.seriesId}`)).body)).toEqual(['Current']);
    expect(spy).not.toHaveBeenCalled();

    expect(titles((await next()).body).sort()).toEqual(['Back', 'Current', 'Other']);
    expect(spy.mock.calls).toEqual([[[...back.seasonIds, ...other.seasonIds], '2026-03-05']]);
  });

  it('keeps the pinned and hidden choices of the user', async () => {
    const pinned = returning('Pinned', 910, '2026-04-09');
    const hidden = returning('Hidden', 920, '2026-04-09');
    await api.app.inject({ method: 'PUT', url: `/api/series/${pinned.seriesId}/next-pinned` });
    await api.app.inject({ method: 'PUT', url: `/api/series/${hidden.seriesId}/next-hidden` });
    const { body } = await next();
    expect(titles(body)).toEqual(['Pinned']);
    expect(body.rows[0]).toMatchObject({ group: 'pinned', availability: 'airs' });
  });

  it('stays as one ready row on the air date, before and after the season is reopened', async () => {
    const { seasonIds } = returning('Back', 930, '2026-04-09');
    const [seasonId = 0] = seasonIds;
    api.clock.now = new Date('2026-04-09T08:00:00Z');
    const row = {
      season: { id: seasonId },
      episode: { number: 3, key: '932' },
      availability: 'ready',
      airsOn: null,
    };
    const before = (await next()).body.rows;
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject(row);

    const season = (await api.seasons.get(seasonId))!;
    const catalog = (await new SqliteSeasonEpisodesRepository(api.db).get(seasonId))!;
    const reopener = new PremiereReopener(api.seasons, () => api.clock.now);
    expect(await reopener.reopen(season, catalog, catalog.episodes)).toBe(1);
    await new SqliteSeasonEpisodesRepository(api.db).put({
      ...catalog,
      fetchedAt: api.clock.now.toISOString(),
    });
    expect((await api.seasons.get(seasonId))?.status).toBe('in_progress');
    const after = (await next()).body.rows;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject(row);
  });
});

describe('taking a series off the list', () => {
  const hide = (seriesId: number, headers: Record<string, string> = {}) =>
    api.app.inject({ method: 'PUT', url: `/api/series/${seriesId}/next-hidden`, headers });
  const unhide = (seriesId: number) =>
    api.app.inject({ method: 'DELETE', url: `/api/series/${seriesId}/next-hidden` });
  const patch = (seasonId: number, body: EpisodeOperation) =>
    api.app.inject({ method: 'PATCH', url: `/api/seasons/${seasonId}/episodes`, payload: body });
  const stored = (seriesId: number) =>
    (
      api.db
        .prepare('SELECT next_hidden_at FROM series_entry WHERE series_id = ?')
        .get(seriesId) as { next_hidden_at: string | null }
    ).next_hidden_at;

  function show(title: string, ids: number[], activity: string | null = null) {
    return addShow({
      title,
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(...ids) }],
      lastActivityAt: activity,
    });
  }

  it('hides it with the server time, keeps every season status, and brings it back on undo', async () => {
    const kept = show('Kept', [601, 602]);
    const gone = show('Gone', [611, 612], '2026-03-01T10:00:00.000Z');
    show('Also here', [621]);
    expect((await hide(gone.seriesId)).statusCode).toBe(204);
    expect(stored(gone.seriesId)).toBe('2026-03-05T12:00:00.000Z');
    expect(titles((await next()).body).sort()).toEqual(['Also here', 'Kept']);
    expect((await next(`?series=${gone.seriesId}`)).body.rows).toEqual([]);
    expect(
      api.db
        .prepare('SELECT status FROM season_entry WHERE season_id = ?')
        .get(gone.seasonIds[0] ?? 0),
    ).toEqual({ status: 'in_progress' });
    expect(stored(kept.seriesId)).toBeNull();

    expect((await unhide(gone.seriesId)).statusCode).toBe(204);
    expect(stored(gone.seriesId)).toBeNull();
    expect(titles((await next()).body)).toContain('Gone');
  });

  it('counts a series without recorded activity as older than the removal', async () => {
    const quiet = show('Quiet', [631]);
    expect((await hide(quiet.seriesId)).statusCode).toBe(204);
    expect((await next()).body.rows).toEqual([]);
  });

  it('brings the series back when an episode is marked or skipped from its season page', async () => {
    const marked = show('Marked', [641, 642, 643]);
    const skipped = show('Skipped', [651, 652, 653]);
    await hide(marked.seriesId);
    await hide(skipped.seriesId);
    expect((await next()).body.rows).toEqual([]);

    api.clock.now = new Date('2026-03-06T09:00:00Z');
    await patch(marked.seasonIds[0] ?? 0, { op: 'mark', keys: ['641'], date: '2026-03-06' });
    expect(titles((await next()).body)).toEqual(['Marked']);
    await patch(skipped.seasonIds[0] ?? 0, { op: 'skip', keys: ['651'] });
    expect(titles((await next()).body).sort()).toEqual(['Marked', 'Skipped']);
  });

  it('keeps a series hidden while its activity is not newer than the removal', async () => {
    const same = show('Same', [661, 662]);
    await hide(same.seriesId);
    await patch(same.seasonIds[0] ?? 0, { op: 'mark', keys: ['661'], date: '2026-03-05' });
    expect((await next()).body.rows).toEqual([]);
  });

  it('answers 404 for a series that is not in the library of the user', async () => {
    await new SqliteUserRepository(api.db).create({ name: 'Friend', email: null });
    const theirs = addShow({
      title: 'Theirs',
      userId: 2,
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(671) }],
    });
    expect((await hide(theirs.seriesId)).statusCode).toBe(404);
    expect((await hide(99999)).statusCode).toBe(404);
    expect((await unhide(theirs.seriesId)).statusCode).toBe(404);
    expect((await hide(0)).statusCode).toBe(400);
  });

  it('refuses a read-only token', async () => {
    const mine = show('Mine', [681]);
    const { secret } = await api.tokens.create(1, {
      name: 'reader',
      scope: 'read',
      expiresInDays: null,
    });
    expect((await hide(mine.seriesId, { authorization: `Bearer ${secret}` })).statusCode).toBe(403);
    expect(stored(mine.seriesId)).toBeNull();
  });
});

describe('groups and pinning', () => {
  const pin = (seriesId: number, headers: Record<string, string> = {}) =>
    api.app.inject({ method: 'PUT', url: `/api/series/${seriesId}/next-pinned`, headers });
  const unpin = (seriesId: number) =>
    api.app.inject({ method: 'DELETE', url: `/api/series/${seriesId}/next-pinned` });
  const hide = (seriesId: number) =>
    api.app.inject({ method: 'PUT', url: `/api/series/${seriesId}/next-hidden` });
  const marks = (seriesId: number) =>
    api.db
      .prepare('SELECT next_pinned_at, next_hidden_at FROM series_entry WHERE series_id = ?')
      .get(seriesId) as { next_pinned_at: string | null; next_hidden_at: string | null };
  const setDays = (days: number) =>
    api.db
      .prepare(
        'INSERT INTO user_setting (user_id, next_stale_after_days) VALUES (1, ?) ON CONFLICT (user_id) DO UPDATE SET next_stale_after_days = excluded.next_stale_after_days',
      )
      .run(days);

  function show(title: string, ids: number[], activity: string | null, airDate = '2026-01-01') {
    return addShow({
      title,
      seasons: [
        {
          number: 1,
          status: 'in_progress',
          episodes: ids.map((id) => ({ id, airDate })),
        },
      ],
      lastActivityAt: activity,
    });
  }

  it('lists pinned, active, waiting and stale rows in that order', async () => {
    show('Old', [701], '2025-06-01T10:00:00.000Z');
    show('Recent', [711], '2026-03-01T10:00:00.000Z');
    show('Later', [721], '2026-03-04T10:00:00.000Z');
    show('Waiting', [731], '2026-03-04T10:00:00.000Z', '2026-04-01');
    const pinned = show('Pinned', [741], '2025-01-01T10:00:00.000Z');
    expect((await pin(pinned.seriesId)).statusCode).toBe(204);
    const { body } = await next();
    expect(titles(body)).toEqual(['Pinned', 'Later', 'Recent', 'Waiting', 'Old']);
    expect(body.rows.map((r) => [r.group, r.pinned, r.activityOn])).toEqual([
      ['pinned', true, '2025-01-01'],
      ['active', false, '2026-03-04'],
      ['active', false, '2026-03-01'],
      ['waiting', false, '2026-03-04'],
      ['stale', false, '2025-06-01'],
    ]);
    expect((await next(`?series=${pinned.seriesId}`)).body.rows[0]).toMatchObject({
      group: 'pinned',
      pinned: true,
    });
  });

  it('reads the stale delay from the user settings, and never when it is 0', async () => {
    show('Month', [751], '2026-01-20T10:00:00.000Z');
    expect((await next()).body.rows[0]?.group).toBe('active');
    setDays(30);
    expect((await next()).body.rows[0]?.group).toBe('stale');
    setDays(0);
    expect((await next()).body.rows[0]?.group).toBe('active');
  });

  it('pins with the server time, shows a hidden series again and unpins', async () => {
    const mine = show('Mine', [761], '2026-03-01T10:00:00.000Z');
    expect((await hide(mine.seriesId)).statusCode).toBe(204);
    expect((await next()).body.rows).toEqual([]);
    expect((await pin(mine.seriesId)).statusCode).toBe(204);
    expect(marks(mine.seriesId)).toEqual({
      next_pinned_at: '2026-03-05T12:00:00.000Z',
      next_hidden_at: null,
    });
    expect((await next()).body.rows[0]?.group).toBe('pinned');
    expect((await unpin(mine.seriesId)).statusCode).toBe(204);
    expect(marks(mine.seriesId).next_pinned_at).toBeNull();
    expect((await next()).body.rows[0]?.group).toBe('active');
  });

  it('keeps next_hidden_at when unpinning', async () => {
    const mine = show('Mine', [771], '2026-03-01T10:00:00.000Z');
    await pin(mine.seriesId);
    await hide(mine.seriesId);
    await unpin(mine.seriesId);
    expect(marks(mine.seriesId).next_hidden_at).not.toBeNull();
  });

  it('answers 404 for a series that is not in the library of the user', async () => {
    await new SqliteUserRepository(api.db).create({ name: 'Friend', email: null });
    const theirs = addShow({
      title: 'Theirs',
      userId: 2,
      seasons: [{ number: 1, status: 'in_progress', episodes: aired(781) }],
    });
    expect((await pin(theirs.seriesId)).statusCode).toBe(404);
    expect((await pin(99999)).statusCode).toBe(404);
    expect((await unpin(theirs.seriesId)).statusCode).toBe(404);
    expect((await pin(0)).statusCode).toBe(400);
    expect(marks(theirs.seriesId).next_pinned_at).toBeNull();
  });

  it('refuses a read-only token', async () => {
    const mine = show('Mine', [791], '2026-03-01T10:00:00.000Z');
    const { secret } = await api.tokens.create(1, {
      name: 'reader',
      scope: 'read',
      expiresInDays: null,
    });
    expect((await pin(mine.seriesId, { authorization: `Bearer ${secret}` })).statusCode).toBe(403);
    expect(marks(mine.seriesId).next_pinned_at).toBeNull();
  });
});
