import { beforeEach, describe, expect, it } from 'vitest';
import type { Season, Series } from '@metrack/domain';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { SqliteEpisodeWatchRepository } from '../src/storage/sqlite/SqliteEpisodeWatchRepository.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { insertSeason } from './support/insertSeason.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';
import {
  DANDADAN_ID,
  DANDADAN_SEASONS_GROUP,
  danDaDanDetails,
  danDaDanGroups,
  danDaDanSeasonsGroup,
  FRIEREN_COURS_GROUP,
  FRIEREN_ID,
  FRIEREN_SEASONS_GROUP,
  frierenDetails,
  frierenGroups,
  frierenSeasonsGroup,
  TMDB,
} from './support/tmdbGroupFixtures.js';

let api: TestApi;
let users: SqliteUserRepository;
let routes: Record<string, object>;
let net: ReturnType<typeof pathFetch>;
let scope: AsyncUserScope;

const byHeader: Authenticator = {
  userFor: async (headers) => users.get(Number(headers.get('x-test-user'))),
};

beforeEach(async () => {
  routes = {
    [`${TMDB}/tv/${FRIEREN_ID}`]: frierenDetails(),
    [`${TMDB}/tv/${FRIEREN_ID}/episode_groups`]: frierenGroups(),
    [`${TMDB}/tv/episode_group/${FRIEREN_SEASONS_GROUP}`]: frierenSeasonsGroup(),
    [`${TMDB}/tv/${DANDADAN_ID}`]: danDaDanDetails(),
    [`${TMDB}/tv/${DANDADAN_ID}/episode_groups`]: danDaDanGroups(),
    [`${TMDB}/tv/episode_group/${DANDADAN_SEASONS_GROUP}`]: danDaDanSeasonsGroup(),
  };
  net = pathFetch(routes);
  scope = new AsyncUserScope();
  api = await createTestApi(net.fetch, {
    scope,
    authenticator: byHeader,
  });
  users = new SqliteUserRepository(api.db);
  await users.create({ name: 'Normal', email: null });
  await users.create({ name: 'Other', email: null });
});

function as(userId: number) {
  const headers = { 'x-test-user': String(userId) };
  return {
    get: (url: string) => api.app.inject({ method: 'GET', url, headers }),
    post: (url: string, payload: object) =>
      api.app.inject({ method: 'POST', url, headers, payload }),
    patch: (url: string, payload: object) =>
      api.app.inject({ method: 'PATCH', url, headers, payload }),
    put: (url: string, payload: object) => api.app.inject({ method: 'PUT', url, headers, payload }),
  };
}

const owner = as(1);
const normal = as(2);
const other = as(3);

async function addSeries(client: ReturnType<typeof as>, tmdbId: number): Promise<number> {
  const response = await client.post('/api/titles', { type: 'series', externalId: String(tmdbId) });
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

async function addSeason(
  client: ReturnType<typeof as>,
  userId: number,
  seriesId: number,
  fields: Parameters<typeof insertSeason>[2],
): Promise<void> {
  await insertSeason(api, seriesId, fields, { scope, userId });
  await client.post(`/api/metadata/series/${seriesId}/refresh`, {});
}

async function seriesOf(client: ReturnType<typeof as>, id: number) {
  return (await client.get(`/api/series/${id}`)).json() as Series & { seasons: Season[] };
}

describe('the group a refresh suggests', () => {
  it('suggests the only Seasons group when a season TMDB does not know exists, and moves nobody', async () => {
    const seriesId = (
      await owner.post('/api/series', { title: 'Frieren', tmdbId: FRIEREN_ID })
    ).json().id;
    await addSeason(owner, 1, seriesId, {
      number: 1,
      firstAirDate: '2023-09-29',
      episodeCount: 38,
    });
    await addSeason(owner, 1, seriesId, {
      number: 2,
      firstAirDate: '2026-01-16',
      episodeCount: 10,
    });

    const series = await seriesOf(owner, seriesId);
    expect(series.tmdbEpisodeGroup).toBe(FRIEREN_SEASONS_GROUP);
    expect(series.entryTmdbEpisodeGroup).toBeNull();
    expect(series.seasons.map((season) => season.episodeGroup)).toEqual([null, null]);
    expect(series.seasons.map((s) => [s.number, s.tmdbSeasonNumber])).toEqual([
      [1, 1],
      [2, null],
    ]);
  });

  it('suggests the Seasons group when TMDB drops a linked season, keeping seasons and watches', async () => {
    const detailsUrl = `${TMDB}/tv/${FRIEREN_ID}`;
    routes[detailsUrl] = frierenDetails({
      number_of_seasons: 2,
      seasons: [
        { season_number: 1, episode_count: 28, air_date: '2023-09-29' },
        { season_number: 2, episode_count: 10, air_date: '2026-01-16' },
      ],
    });
    const seriesId = await addSeries(normal, FRIEREN_ID);
    const before = await seriesOf(normal, seriesId);
    expect(before.tmdbEpisodeGroup).toBeNull();
    expect(before.seasons.map((s) => s.tmdbSeasonNumber)).toEqual([1, 2]);

    const watches = new SqliteEpisodeWatchRepository(api.db, scope);
    const watched = {
      s1e1: [],
      s2e1: [
        { startedAt: '2026-01-16', finishedAt: '2026-01-17' },
        { startedAt: '2026-01-18', finishedAt: '2026-01-19' },
      ],
    };
    await watches.replace(2, seriesId, watched);
    routes[detailsUrl] = frierenDetails();

    const refreshed = await normal.post(`/api/metadata/series/${seriesId}/refresh`, {});
    expect(refreshed.statusCode).toBe(200);
    const after = await seriesOf(normal, seriesId);
    expect(after.tmdbEpisodeGroup).toBe(FRIEREN_SEASONS_GROUP);
    expect(after.entryTmdbEpisodeGroup).toBeNull();
    expect(after.seasons.map((s) => [s.id, s.number, s.episodeGroup])).toEqual(
      before.seasons.map((s) => [s.id, s.number, null]),
    );
    expect(await scope.run(2, () => watches.get(seriesId))).toEqual(watched);
  });

  it('finds the group when a season TMDB does not know as a regular one is stored, with Jellyfin out of the picture', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    expect((await seriesOf(normal, seriesId)).seasons).toHaveLength(1);

    await addSeason(normal, 2, seriesId, { number: 2 });

    const series = await seriesOf(normal, seriesId);
    expect(series.tmdbEpisodeGroup).toBe(DANDADAN_SEASONS_GROUP);
    expect(series.entryTmdbEpisodeGroup).toBeNull();
    expect(series.seasons.map((s) => [s.number, s.episodeGroup])).toEqual([
      [1, null],
      [2, null],
    ]);
  });

  it('moves nobody who has the series, and whoever adds it afterwards starts in the group', async () => {
    const seriesId = await addSeries(other, DANDADAN_ID);
    expect(await addSeries(normal, DANDADAN_ID)).toBe(seriesId);
    await addSeason(normal, 2, seriesId, { number: 2 });
    const before = await seriesOf(other, seriesId);
    expect(before.tmdbEpisodeGroup).toBe(DANDADAN_SEASONS_GROUP);
    expect(before.entryTmdbEpisodeGroup).toBeNull();
    expect(before.seasons.map((s) => s.episodeGroup)).toEqual([null]);

    expect(await addSeries(owner, DANDADAN_ID)).toBe(seriesId);
    const added = await seriesOf(owner, seriesId);
    expect(added.entryTmdbEpisodeGroup).toBe(DANDADAN_SEASONS_GROUP);
    expect(added.seasons.map((s) => [s.number, s.tmdbSeasonNumber, s.episodeGroup])).toEqual([
      [1, 1, DANDADAN_SEASONS_GROUP],
      [2, 2, DANDADAN_SEASONS_GROUP],
    ]);
    expect(await seriesOf(other, seriesId)).toEqual(before);
  });

  it('leaves the ordering alone when several Seasons groups have the season', async () => {
    routes[`${TMDB}/tv/${DANDADAN_ID}/episode_groups`] = {
      id: DANDADAN_ID,
      results: [
        { id: DANDADAN_SEASONS_GROUP, name: 'Seasons', type: 6, episode_count: 24, group_count: 2 },
        { id: 'second', name: 'Production', type: 6, episode_count: 24, group_count: 2 },
      ],
    };
    routes[`${TMDB}/tv/episode_group/second`] = danDaDanSeasonsGroup();
    const seriesId = await addSeries(normal, DANDADAN_ID);
    await addSeason(normal, 2, seriesId, { number: 2 });

    const series = await seriesOf(normal, seriesId);
    expect(series.tmdbEpisodeGroup).toBeNull();
    expect(series.seasons[1]?.tmdbSeasonNumber).toBeNull();
    const options = (await normal.get(`/api/series/${seriesId}/episode-groups`)).json();
    expect(options.suggested).toBeNull();
    expect(options.groups.map((g: { id: string }) => g.id)).toEqual([
      DANDADAN_SEASONS_GROUP,
      'second',
    ]);
  });

  it('keeps a valid link when its local number differs from its TMDB number', async () => {
    const seriesId = (
      await owner.post('/api/series', { title: 'Frieren', tmdbId: FRIEREN_ID })
    ).json().id;
    const season = await insertSeason(
      api,
      seriesId,
      { number: 2, tmdbSeasonNumber: 1 },
      {
        scope,
        userId: 1,
      },
    );
    expect((await owner.post(`/api/metadata/series/${seriesId}/refresh`, {})).statusCode).toBe(200);
    const series = await seriesOf(owner, seriesId);
    expect(series.tmdbEpisodeGroup).toBeNull();
    expect(series.seasons).toMatchObject([{ id: season.id, number: 2, tmdbSeasonNumber: 1 }]);
    expect(net.calls.some((call) => call.includes('episode_group'))).toBe(false);
  });

  it('does not look for a group again once the series has one suggested', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    await addSeason(normal, 2, seriesId, { number: 2 });
    expect((await seriesOf(normal, seriesId)).tmdbEpisodeGroup).toBe(DANDADAN_SEASONS_GROUP);
    const before = net.calls.length;
    await normal.post(`/api/metadata/series/${seriesId}/refresh`, {});
    expect(net.calls.slice(before).some((call) => call.includes('episode_group'))).toBe(false);
  });

  it('offers the suggestion in the options to whoever is not following it', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    await addSeason(normal, 2, seriesId, { number: 2 });
    const options = (await normal.get(`/api/series/${seriesId}/episode-groups`)).json();
    expect(options).toMatchObject({ current: null, suggested: DANDADAN_SEASONS_GROUP });
    await normal.put(`/api/series/${seriesId}/season-ordering`, {
      episodeGroup: DANDADAN_SEASONS_GROUP,
    });
    expect((await normal.get(`/api/series/${seriesId}/episode-groups`)).json()).toMatchObject({
      current: DANDADAN_SEASONS_GROUP,
      suggested: null,
    });
  });

  it('suggests the group in the options when it could not be applied yet', async () => {
    delete routes[`${TMDB}/tv/episode_group/${FRIEREN_SEASONS_GROUP}`];
    const seriesId = (
      await owner.post('/api/series', { title: 'Frieren', tmdbId: FRIEREN_ID })
    ).json().id;
    await addSeason(owner, 1, seriesId, { number: 2, firstAirDate: '2026-01-16' });
    expect((await seriesOf(owner, seriesId)).tmdbEpisodeGroup).toBeNull();

    routes[`${TMDB}/tv/episode_group/${FRIEREN_SEASONS_GROUP}`] = frierenSeasonsGroup();
    const options = (await owner.get(`/api/series/${seriesId}/episode-groups`)).json();
    expect(options).toMatchObject({ current: null, suggested: FRIEREN_SEASONS_GROUP });
    expect(options.groups).toContainEqual({
      id: FRIEREN_COURS_GROUP,
      name: 'Cours',
      type: 7,
      groupCount: 3,
      episodeCount: 38,
    });
  });
});

describe('changing the season ordering', () => {
  const ordering = (client: ReturnType<typeof as>, seriesId: number, group: string | null) =>
    client.put(`/api/series/${seriesId}/season-ordering`, { episodeGroup: group });

  const summary = (series: Series & { seasons: Season[] }) =>
    series.seasons.map((s) => [s.number, s.tmdbSeasonNumber, s.episodeCount, s.status]);

  const entryCount = () =>
    Number((api.db.prepare('SELECT COUNT(*) AS n FROM season_entry').get() as { n: number }).n);

  async function sharedDandadan(): Promise<number> {
    const seriesId = await addSeries(owner, DANDADAN_ID);
    expect(await addSeries(normal, DANDADAN_ID)).toBe(seriesId);
    return seriesId;
  }

  it('moves only the acting user and leaves the other user and the suggestion alone', async () => {
    const seriesId = await sharedDandadan();
    await owner.patch(`/api/seasons/${(await seriesOf(owner, seriesId)).seasons[0]?.id}`, {
      rating: 5,
      review: 'Great',
      tags: ['keep'],
    });
    const ownerBefore = await seriesOf(owner, seriesId);

    const changed = await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect(changed.statusCode).toBe(200);
    expect(changed.json().tmdbEpisodeGroup).toBeNull();
    expect(changed.json().entryTmdbEpisodeGroup).toBe(DANDADAN_SEASONS_GROUP);

    const mine = await seriesOf(normal, seriesId);
    expect(summary(mine)).toEqual([
      [1, 1, 12, 'planned'],
      [2, 2, 12, 'planned'],
    ]);
    expect(mine.seasons.map((s) => s.episodeGroup)).toEqual([
      DANDADAN_SEASONS_GROUP,
      DANDADAN_SEASONS_GROUP,
    ]);
    expect(await seriesOf(owner, seriesId)).toEqual(ownerBefore);
    expect(
      api.db.prepare("SELECT COUNT(*) AS n FROM season WHERE episode_group = ''").get(),
    ).toEqual({ n: 1 });
  });

  it('goes back and forth without losing what was written in either ordering', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    const regular = (await seriesOf(normal, seriesId)).seasons[0] as Season;
    await normal.patch(`/api/seasons/${regular.id}`, {
      rating: 6,
      review: 'Regular review',
      tags: ['regular'],
    });
    let entries = entryCount();

    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect(entryCount()).toBeGreaterThanOrEqual(entries);
    entries = entryCount();
    const first = (await seriesOf(normal, seriesId)).seasons[0] as Season;
    expect(first.id).not.toBe(regular.id);
    expect(first.rating).toBeNull();
    await normal.patch(`/api/seasons/${first.id}`, { rating: 7, review: 'Group review' });

    await ordering(normal, seriesId, null);
    expect(entryCount()).toBe(entries);
    const back = await seriesOf(normal, seriesId);
    expect(back.seasons).toMatchObject([
      { id: regular.id, rating: 6, review: 'Regular review', tags: ['regular'] },
    ]);

    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect(entryCount()).toBe(entries);
    const again = (await seriesOf(normal, seriesId)).seasons[0];
    expect(again).toMatchObject({ id: first.id, rating: 7, review: 'Group review' });
  });

  it('does nothing when the user already follows the ordering', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    const before = await seriesOf(normal, seriesId);
    const calls = net.calls.length;
    expect((await ordering(normal, seriesId, null)).statusCode).toBe(200);
    expect(await seriesOf(normal, seriesId)).toEqual(before);
    expect(net.calls).toHaveLength(calls);
  });

  it('rejects an unknown group', async () => {
    const seriesId = await addSeries(normal, FRIEREN_ID);
    const unknown = await ordering(normal, seriesId, 'missing');
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().code).toBe('unknown_episode_group');
  });

  it('rejects a series that is not linked to TMDB', async () => {
    const seriesId = (await owner.post('/api/series', { title: 'Local' })).json().id;
    const response = await owner.put(`/api/series/${seriesId}/season-ordering`, {
      episodeGroup: 'x',
    });
    expect(response.json().code).toBe('no_tmdb_id');
  });

  it('creates the seasons the new ordering has and relinks the ones it already had', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    const series = await seriesOf(normal, seriesId);
    expect(summary(series)).toEqual([
      [1, 1, 12, 'planned'],
      [2, 2, 12, 'planned'],
    ]);
    expect(series.seasons[1]?.firstAirDate).toBe('2025-07-03');
    const before = series.seasons.map((s) => s.id);
    await ordering(normal, seriesId, null);
    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect((await seriesOf(normal, seriesId)).seasons.map((s) => s.id)).toEqual(before);
  });

  it("derives the acting user's season entries of the new ordering from their watches", async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    const day = (finishedAt: string) => ({ startedAt: finishedAt, finishedAt });
    api.db
      .prepare('INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (2, ?, ?)')
      .run(
        seriesId,
        JSON.stringify({
          s1e1: [day('2026-03-01')],
          s1e2: [day('2026-03-02')],
          s2e1: [day('2026-03-05')],
        }),
      );
    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    const entries = api.db
      .prepare(
        `SELECT e.status, e.started_at, e.watched_count FROM season_entry e JOIN season s ON s.id = e.season_id
         WHERE e.user_id = 2 AND s.series_id = ? AND s.episode_group = ? ORDER BY s.number`,
      )
      .all(seriesId, DANDADAN_SEASONS_GROUP);
    expect(entries).toEqual([
      { status: 'in_progress', started_at: '2026-03-01', watched_count: 2 },
      { status: 'in_progress', started_at: '2026-03-05', watched_count: 1 },
    ]);
  });

  it('does not touch what the user watched of the series', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    const watched = JSON.stringify({ '123': [], s1e4: [] });
    api.db
      .prepare('INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (2, ?, ?)')
      .run(seriesId, watched);
    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect(api.db.prepare('SELECT watched FROM series_episode_entry').get()).toEqual({ watched });
  });

  it('keeps a season the new ordering lacks, in the ordering it belongs to', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    await addSeason(normal, 2, seriesId, { number: 5 });
    const extra = (await seriesOf(normal, seriesId)).seasons[1] as Season;
    const seasonRows = () =>
      Number((api.db.prepare('SELECT COUNT(*) AS n FROM season').get() as { n: number }).n);
    const entries = entryCount();

    await ordering(normal, seriesId, DANDADAN_SEASONS_GROUP);
    expect(seasonRows()).toBe(4);
    expect(entryCount()).toBeGreaterThanOrEqual(entries);
    await ordering(normal, seriesId, null);
    expect((await seriesOf(normal, seriesId)).seasons.map((s) => s.id)).toContain(extra.id);
  });
});

describe('editing shared catalog fields as the owner', () => {
  it('changes a season number for every user only with forAll, and only for the owner', async () => {
    const seriesId = await addSeries(owner, FRIEREN_ID);
    await addSeries(normal, FRIEREN_ID);
    const season = (await seriesOf(owner, seriesId)).seasons[0] as Season;

    const plain = await owner.patch(`/api/seasons/${season.id}`, { tmdbSeasonNumber: 5 });
    expect(plain.statusCode).toBe(409);
    const byNormal = await normal.patch(`/api/seasons/${season.id}?forAll=true`, {
      tmdbSeasonNumber: 5,
    });
    expect(byNormal.statusCode).toBe(409);

    const forced = await owner.patch(`/api/seasons/${season.id}?forAll=true`, {
      tmdbSeasonNumber: 5,
    });
    expect(forced.statusCode).toBe(200);
    expect(forced.json().tmdbSeasonNumber).toBe(5);
    expect((await normal.get(`/api/seasons/${season.id}`)).json().tmdbSeasonNumber).toBe(5);
  });
});

describe('adding seasons by hand', () => {
  it('has no route to add a season by hand for anyone', async () => {
    const seriesId = await addSeries(normal, DANDADAN_ID);
    expect((await normal.post('/api/seasons', { seriesId, number: 7 })).statusCode).toBe(404);
    expect((await owner.post('/api/seasons', { seriesId, number: 7 })).statusCode).toBe(404);
    expect((await seriesOf(normal, seriesId)).seasons).toHaveLength(1);
  });

  it('keeps refusing normal users the other hand-added items', async () => {
    expect((await normal.post('/api/series', { title: 'Local' })).statusCode).toBe(403);
  });
});
