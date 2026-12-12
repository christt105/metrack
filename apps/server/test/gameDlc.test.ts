import { beforeEach, describe, expect, it } from 'vitest';
import type { FetchFn } from '../src/http/FetchFn.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';

let api: TestApi;

const create = async (title: string, extra: object = {}) =>
  (
    await api.app.inject({ method: 'POST', url: '/api/games', payload: { title, ...extra } })
  ).json() as { id: number };
const patch = (id: number, payload: object) =>
  api.app.inject({ method: 'PATCH', url: `/api/games/${id}`, payload });
const detail = async (id: number) =>
  (await api.app.inject({ method: 'GET', url: `/api/games/${id}` })).json();

beforeEach(async () => {
  api = await createTestApi((() => Promise.resolve(new Response('x', { status: 404 }))) as FetchFn);
});

describe('DLC linked to their base game', () => {
  it('shows the DLC on the base game, oldest first, and the base game on each DLC', async () => {
    const base = await create('Hollow Knight: Silksong', { releaseDate: '2025-09-04' });
    const later = await create('Second DLC', { releaseDate: '2027-01-01' });
    const dlc = await create('Sea of Sorrow', { releaseDate: '2026-12-01', parentId: base.id });
    expect((await patch(later.id, { parentId: base.id })).statusCode).toBe(200);
    const shown = await detail(base.id);
    expect(shown.parent).toBeNull();
    expect(shown.dlcs.map((game: { title: string }) => game.title)).toEqual([
      'Sea of Sorrow',
      'Second DLC',
    ]);
    expect(shown.dlcs[0]).toMatchObject({
      id: dlc.id,
      status: 'planned',
      releaseDate: '2026-12-01',
    });
    const own = await detail(dlc.id);
    expect(own).toMatchObject({ parentId: base.id, dlcs: [] });
    expect(own.parent).toMatchObject({ id: base.id, title: 'Hollow Knight: Silksong' });
  });

  it('refuses a base game that is missing, the game itself, a DLC, or a game with DLC of its own', async () => {
    const base = await create('Base');
    const dlc = await create('DLC', { parentId: base.id });
    const other = await create('Other');
    const code = async (id: number, parentId: number) => {
      const response = await patch(id, { parentId });
      return response.statusCode === 200 ? 'ok' : response.json().code;
    };
    expect(await code(other.id, 999)).toBe('invalid_parent');
    expect(await code(other.id, other.id)).toBe('invalid_parent');
    expect(await code(other.id, dlc.id)).toBe('invalid_parent');
    expect(await code(base.id, other.id)).toBe('invalid_parent');
    expect(
      (
        await api.app.inject({
          method: 'POST',
          url: '/api/games',
          payload: { title: 'X', parentId: 999 },
        })
      ).statusCode,
    ).toBe(400);
    expect(await code(dlc.id, other.id)).toBe('ok');
    expect((await patch(dlc.id, { parentId: null })).json().parentId).toBeNull();
  });

  it('records a link made by hand in the catalog and keeps it when the user unlinks', async () => {
    const base = await create('Base');
    const dlc = (await create('DLC')).id;
    const shared = () =>
      api.db.prepare('SELECT shared_parent_id AS p FROM videogame WHERE id = ?').get(dlc)?.p;
    expect(shared()).toBeNull();
    await patch(dlc, { parentId: base.id });
    expect(shared()).toBe(base.id);
    await patch(dlc, { parentId: null });
    expect(shared()).toBe(base.id);
  });

  it('unlinks the DLC when their base game leaves the library', async () => {
    const base = await create('Base');
    const dlc = await create('DLC', { parentId: base.id });
    expect(
      (await api.app.inject({ method: 'DELETE', url: `/api/games/${base.id}` })).statusCode,
    ).toBe(204);
    expect(await detail(dlc.id)).toMatchObject({ parentId: null, parent: null });
  });
});
