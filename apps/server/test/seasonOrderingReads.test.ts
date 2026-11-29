import { beforeEach, describe, expect, it } from 'vitest';
import type { Season } from '@metrack/domain';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { fakeFetch } from './support/fakeFetch.js';
import { readZip } from './support/readZip.js';

const GROUP = 'arcs';
const TODAY = new Date().toISOString().slice(0, 10);

let api: TestApi;
let users: SqliteUserRepository;
let seriesId: number;
const ids: Record<string, number> = {};

const byHeader: Authenticator = {
  userFor: async (headers) => users.get(Number(headers.get('x-test-user'))),
};

const as = (userId: number) => ({
  get: (url: string) =>
    api.app.inject({ method: 'GET', url, headers: { 'x-test-user': String(userId) } }),
});
const first = as(1);
const second = as(2);

function insertSeason(label: string, group: string, number: number, title: string): void {
  ids[label] = Number(
    api.db
      .prepare(
        'INSERT INTO season (series_id, episode_group, number, title, episode_count) VALUES (?, ?, ?, ?, 2)',
      )
      .run(seriesId, group, number, title).lastInsertRowid,
  );
}

function insertEntry(userId: number, label: string, rating: number | null, review: string): void {
  api.db
    .prepare(
      "INSERT INTO season_entry (user_id, season_id, status, rating, review) VALUES (?, ?, 'in_progress', ?, ?)",
    )
    .run(userId, ids[label] as number, rating, review);
}

beforeEach(async () => {
  api = await createTestApi(fakeFetch({}).fetch, {
    scope: new AsyncUserScope(),
    authenticator: byHeader,
  });
  users = new SqliteUserRepository(api.db);
  await users.create({ name: 'Second', email: null });
  seriesId = Number(
    api.db.prepare(`INSERT INTO series (tmdb_id, title) VALUES (1, 'Show')`).run().lastInsertRowid,
  );
  insertSeason('regular1', '', 1, 'Regular One');
  insertSeason('regular2', '', 2, 'Regular Two');
  insertSeason('arc1', GROUP, 1, 'Arc One');
  api.db
    .prepare(
      'INSERT INTO series_entry (user_id, series_id, follow, tmdb_episode_group) VALUES (1, ?, 1, NULL)',
    )
    .run(seriesId);
  api.db
    .prepare(
      'INSERT INTO series_entry (user_id, series_id, follow, tmdb_episode_group) VALUES (2, ?, 1, ?)',
    )
    .run(seriesId, GROUP);
  insertEntry(1, 'regular1', 7, 'first regular');
  insertEntry(1, 'regular2', null, '');
  insertEntry(1, 'arc1', 3, 'first left in arcs');
  insertEntry(2, 'arc1', 9, 'second arc');
  insertEntry(2, 'regular1', 2, 'second left in regular');
  api.db
    .prepare('INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (?, ?, ?)')
    .run(1, seriesId, JSON.stringify({ s1e1: [{ startedAt: TODAY, finishedAt: TODAY }] }));
  api.db
    .prepare('INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (?, ?, ?)')
    .run(2, seriesId, JSON.stringify({ s1e1: [{ startedAt: TODAY, finishedAt: TODAY }] }));
});

async function seasonsOf(client: ReturnType<typeof as>): Promise<Season[]> {
  const response = await client.get(`/api/series/${seriesId}`);
  expect(response.statusCode).toBe(200);
  return response.json().seasons;
}

describe('reading seasons by the ordering of the user', () => {
  it('shows each user only the seasons of their ordering, with their own data', async () => {
    const mine = await seasonsOf(first);
    expect(mine.map((s) => [s.id, s.title, s.rating, s.review])).toEqual([
      [ids.regular1, 'Regular One', 7, 'first regular'],
      [ids.regular2, 'Regular Two', null, ''],
    ]);
    const theirs = await seasonsOf(second);
    expect(theirs.map((s) => [s.id, s.title, s.rating, s.review])).toEqual([
      [ids.arc1, 'Arc One', 9, 'second arc'],
    ]);
  });

  it('counts the seasons of each ordering in the library', async () => {
    const countOf = async (client: ReturnType<typeof as>) => {
      const items = (await client.get('/api/media')).json().items as {
        type: string;
        id: number;
        seasonCount?: number | null;
      }[];
      return {
        seasons: items.filter((i) => i.type === 'season').map((i) => i.id),
        series: items.find((i) => i.type === 'series')?.seasonCount,
      };
    };
    expect(await countOf(first)).toEqual({ seasons: [ids.regular1, ids.regular2], series: 2 });
    expect(await countOf(second)).toEqual({ seasons: [ids.arc1], series: 1 });
  });

  it('lists the next episode of the season of each ordering', async () => {
    const nextSeasonIds = async (client: ReturnType<typeof as>) =>
      ((await client.get('/api/next')).json().rows as { season: { id: number } }[]).map(
        (row) => row.season.id,
      );
    expect(await nextSeasonIds(first)).toEqual([ids.regular1]);
    expect(await nextSeasonIds(second)).toEqual([ids.arc1]);
  });

  it('shows the public page of the owner with the ordering of the owner', async () => {
    const published = await api.app.inject({
      method: 'PATCH',
      url: '/api/settings/public-page',
      payload: { handle: 'christian', enabled: true },
      headers: { 'x-test-user': '1' },
    });
    expect(published.statusCode).toBe(200);
    const page = await api.app.inject({ method: 'GET', url: `/u/christian/series/${seriesId}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain(`/season/${ids.regular1}`);
    expect(page.body).toContain(`/season/${ids.regular2}`);
    expect(page.body).not.toContain(`/season/${ids.arc1}`);
  });

  it('falls back to the ordering of the series when the ordering of the user has no seasons', async () => {
    api.db
      .prepare("UPDATE series_entry SET tmdb_episode_group = 'missing' WHERE user_id = 2")
      .run();
    const theirs = await seasonsOf(second);
    expect(theirs.map((s) => s.id)).toEqual([ids.regular1]);
    expect(theirs[0]?.review).toBe('second left in regular');
  });

  it('exports the entries of every ordering and marks the ordering of each', async () => {
    const response = await first.get('/api/account/export');
    expect(response.statusCode).toBe(200);
    const data = JSON.parse(readZip(response.rawPayload).get('data.json')!.toString('utf8'));
    expect((data.seasons as Season[]).map((s) => [s.id, s.episodeGroup, s.review])).toEqual([
      [ids.regular1, null, 'first regular'],
      [ids.regular2, null, ''],
      [ids.arc1, GROUP, 'first left in arcs'],
    ]);
  });
});
