import { beforeEach, describe, expect, it } from 'vitest';
import type { TimeEntriesResponse } from '@metrack/domain';
import type { FetchFn } from '../src/http/FetchFn.js';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
import { SqliteSteamLibraryRepository } from '../src/storage/sqlite/SqliteSteamLibraryRepository.js';
import { OWNER_ID } from '../src/users/OWNER_ID.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { NO_CATALOG_VERSION } from './support/NO_CATALOG_VERSION.js';

let api: TestApi;
let versions: MemoryContentVersions;

const send = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  api.app.inject({ method, url, ...(payload ? { payload } : {}) });
const create = async (collection: 'games' | 'books', payload: object) =>
  ((await send('POST', `/api/${collection}`, payload)).json() as { id: number }).id;
const time = async (url: string) => (await send('GET', url)).json() as TimeEntriesResponse;
const days = (response: TimeEntriesResponse) =>
  response.entries.map(({ date, minutes }) => [date, minutes]);

beforeEach(async () => {
  versions = new MemoryContentVersions(NO_CATALOG_VERSION);
  api = await createTestApi(
    (() => Promise.resolve(new Response('x', { status: 404 }))) as FetchFn,
    {
      contentVersions: versions,
    },
  );
});

describe('time entries of a game or book without Steam snapshots', () => {
  it('adds minutes to a day, summing into its entry, and keeps the total as the sum', async () => {
    const id = await create('games', { title: 'Celeste' });
    const base = `/api/games/${id}/time-entries`;
    expect(await time(base)).toEqual({
      entries: [],
      totalMinutes: null,
      unplacedMinutes: null,
      undatedMinutes: null,
    });
    const added = await send('POST', base, { date: '2026-03-01', minutes: 60 });
    expect(added.statusCode).toBe(201);
    await send('POST', base, { date: '2025-12-31', minutes: 30 });
    const summed = (await send('POST', base, { date: '2026-03-01', minutes: 15 })).json();
    expect(days(summed)).toEqual([
      ['2025-12-31', 30],
      ['2026-03-01', 75],
    ]);
    expect(summed).toMatchObject({ totalMinutes: 105, unplacedMinutes: null, undatedMinutes: 0 });
    expect(summed.entries[0]).toMatchObject({ kind: 'videogame', itemId: id });
    expect((await send('GET', `/api/games/${id}`)).json().timeSpentMinutes).toBe(105);
    expect(await versions.current(OWNER_ID)).toBe(4);
  });

  it('edits and deletes entries of a book, merging an entry moved onto a day that has one', async () => {
    const id = await create('books', { title: 'Dune' });
    const base = `/api/books/${id}/time-entries`;
    await send('POST', base, { date: '2026-01-10', minutes: 20 });
    const both = (await send('POST', base, { date: '2026-01-12', minutes: 40 })).json();
    const [first, second] = both.entries;
    const edited = await send('PATCH', `${base}/${first.id}`, { minutes: 25 });
    expect(edited.json()).toMatchObject({ totalMinutes: 65 });
    const merged = (await send('PATCH', `${base}/${first.id}`, { date: '2026-01-12' })).json();
    expect(days(merged)).toEqual([['2026-01-12', 65]]);
    expect(merged.entries[0].id).toBe(second.id);
    const removed = (await send('DELETE', `${base}/${second.id}`)).json();
    expect(removed).toEqual({
      entries: [],
      totalMinutes: null,
      unplacedMinutes: null,
      undatedMinutes: null,
    });
    expect((await send('DELETE', `${base}/${second.id}`)).statusCode).toBe(404);
  });

  it('refuses invalid and future days, entries of another item and a total over the limit', async () => {
    const id = await create('books', { title: 'Dune' });
    const other = await create('books', { title: 'Emma' });
    const base = `/api/books/${id}/time-entries`;
    const bad = async (payload: object) => (await send('POST', base, payload)).json().code;
    expect(await bad({ date: '2026-02-30', minutes: 10 })).toBe('invalid_date');
    expect(await bad({ date: '2026-03-07', minutes: 10 })).toBe('future_date');
    expect((await send('POST', base, { date: '2026-03-06', minutes: 10 })).statusCode).toBe(201);
    expect((await send('POST', base, { date: '2026-03-01', minutes: 0 })).statusCode).toBe(400);
    expect((await send('POST', base, { date: '2026-03-01' })).statusCode).toBe(400);
    const tooMuch = await send('POST', base, { date: '2026-03-01', minutes: 6_000_000 });
    expect(tooMuch.statusCode).toBe(409);
    expect(tooMuch.json()).toMatchObject({
      code: 'time_limit_exceeded',
      details: { availableMinutes: 5_999_990 },
    });
    const [entry] = (await time(base)).entries;
    expect(
      (await send('PATCH', `/api/books/${other}/time-entries/${entry!.id}`, { minutes: 5 }))
        .statusCode,
    ).toBe(404);
    expect((await send('GET', '/api/books/999/time-entries')).statusCode).toBe(404);
    expect((await send('PATCH', `${base}/${entry!.id}`, {})).statusCode).toBe(400);
  });

  it('keeps the undated time when entries are added, edited and deleted', async () => {
    const id = await create('games', { title: 'Celeste' });
    expect((await send('PATCH', `/api/games/${id}`, { timeSpentMinutes: 300 })).statusCode).toBe(
      200,
    );
    const base = `/api/games/${id}/time-entries`;
    const first = (await send('POST', base, { date: '2026-03-01', minutes: 60 })).json();
    expect(first).toMatchObject({ totalMinutes: 360, undatedMinutes: 300 });
    const second = (await send('POST', base, { date: '2026-03-02', minutes: 40 })).json();
    expect(second).toMatchObject({ totalMinutes: 400, undatedMinutes: 300 });
    const edited = await send('PATCH', `${base}/${first.entries[0].id}`, { minutes: 100 });
    expect(edited.json()).toMatchObject({ totalMinutes: 440, undatedMinutes: 300 });
    await send('DELETE', `${base}/${first.entries[0].id}`);
    const left = (await send('DELETE', `${base}/${second.entries[1].id}`)).json();
    expect(left).toMatchObject({ entries: [], totalMinutes: 300, undatedMinutes: 300 });
  });

  it('sets the undated time, keeping the entries and clearing an empty total', async () => {
    const id = await create('books', { title: 'Dune' });
    const base = `/api/books/${id}/time-entries`;
    const undated = `${base}/undated`;
    expect((await send('PUT', undated, { minutes: 0 })).json()).toMatchObject({
      totalMinutes: null,
      undatedMinutes: null,
    });
    expect((await send('PUT', undated, { minutes: 50 })).json()).toMatchObject({
      totalMinutes: 50,
      undatedMinutes: 50,
    });
    await send('POST', base, { date: '2026-03-01', minutes: 10 });
    const set = await send('PUT', undated, { minutes: 20 });
    expect(set.json()).toMatchObject({ totalMinutes: 30, undatedMinutes: 20 });
    const cleared = (await send('PUT', undated, { minutes: 0 })).json();
    expect(cleared).toMatchObject({ totalMinutes: 10, undatedMinutes: 0 });
    const [entry] = cleared.entries;
    const emptied = (await send('DELETE', `${base}/${entry.id}`)).json();
    expect(emptied).toMatchObject({ totalMinutes: null, undatedMinutes: null });
    expect((await send('PUT', undated, { minutes: -1 })).statusCode).toBe(400);
    expect((await send('PUT', undated, {})).statusCode).toBe(400);
    expect(
      (await send('PUT', '/api/books/999/time-entries/undated', { minutes: 1 })).statusCode,
    ).toBe(404);
  });

  it('refuses an undated time that would pass the limit with the entries', async () => {
    const id = await create('books', { title: 'Dune' });
    const base = `/api/books/${id}/time-entries`;
    await send('POST', base, { date: '2026-03-01', minutes: 100 });
    const over = await send('PUT', `${base}/undated`, { minutes: 5_999_901 });
    expect(over.statusCode).toBe(409);
    expect(over.json()).toMatchObject({
      code: 'time_limit_exceeded',
      details: { availableMinutes: 5_999_900 },
    });
    await send('PUT', `${base}/undated`, { minutes: 5_999_900 });
    const tooMuch = await send('POST', base, { date: '2026-03-02', minutes: 1 });
    expect(tooMuch.statusCode).toBe(409);
    expect(tooMuch.json().details).toEqual({ availableMinutes: 0 });
  });

  it('takes a typed total as the whole time, not below its entries', async () => {
    const id = await create('games', { title: 'Celeste' });
    await send('POST', `/api/games/${id}/time-entries`, { date: '2026-03-01', minutes: 60 });
    const below = await send('PATCH', `/api/games/${id}`, { timeSpentMinutes: 59 });
    expect(below.statusCode).toBe(400);
    expect(below.json().code).toBe('time_below_entries');
    expect((await send('PATCH', `/api/games/${id}`, { timeSpentMinutes: null })).statusCode).toBe(
      400,
    );
    const typed = await send('PATCH', `/api/games/${id}`, { timeSpentMinutes: 500 });
    expect(typed.statusCode).toBe(200);
    expect(await time(`/api/games/${id}/time-entries`)).toMatchObject({
      totalMinutes: 500,
      undatedMinutes: 440,
    });
    expect(
      (await send('PATCH', `/api/games/${id}`, { timeSpentMinutes: 60, note: 'Done' })).statusCode,
    ).toBe(200);
  });

  it('exports the entries with the account data', async () => {
    const id = await create('books', { title: 'Dune' });
    await send('POST', `/api/books/${id}/time-entries`, { date: '2026-03-01', minutes: 45 });
    const data = (await send('GET', '/api/account/export/data')).json();
    expect(data.timeEntries).toMatchObject([
      { kind: 'book', itemId: id, date: '2026-03-01', minutes: 45 },
    ]);
  });

  it('exports the Steam playtime per day with the account data', async () => {
    const id = await create('games', { title: 'Hades', timeSpentMinutes: 100 });
    await new SqliteSteamLibraryRepository(api.db).apply(
      OWNER_ID,
      [
        {
          videogameId: id,
          minutes: 160,
          lastPlayedAt: '2026-03-02T21:00:00.000Z',
          entry: true,
          snapshot: false,
          day: true,
        },
      ],
      '2026-03-03T03:00:00.000Z',
    );
    const data = (await send('GET', '/api/account/export/data')).json();
    expect(data.playtimeDays).toEqual([{ videogameId: id, day: '2026-03-02', minutes: 60 }]);
  });

  it('removes the entries with the item', async () => {
    const id = await create('games', { title: 'Celeste' });
    await send('POST', `/api/games/${id}/time-entries`, { date: '2026-03-01', minutes: 60 });
    await send('DELETE', `/api/games/${id}`);
    expect(api.db.prepare('SELECT COUNT(*) AS n FROM time_entry').get()).toEqual({ n: 0 });
  });
});

describe('time entries of a Steam game', () => {
  it('only place the Steam minutes its snapshot rises leave, and never change the total', async () => {
    const id = await create('games', { title: 'Hades', status: 'in_progress' });
    const library = new SqliteSteamLibraryRepository(api.db);
    const update = { videogameId: id, lastPlayedAt: null, entry: true, snapshot: true, day: false };
    await library.apply(OWNER_ID, [{ ...update, minutes: 600 }], '2026-01-20T03:00:00.000Z');
    await library.apply(OWNER_ID, [{ ...update, minutes: 900 }], '2026-02-20T03:00:00.000Z');
    const base = `/api/games/${id}/time-entries`;
    expect(await time(base)).toEqual({
      entries: [],
      totalMinutes: 900,
      unplacedMinutes: 600,
      undatedMinutes: 600,
    });
    const added = (await send('POST', base, { date: '2025-06-01', minutes: 400 })).json();
    expect(added).toMatchObject({ totalMinutes: 900, unplacedMinutes: 200 });
    const over = await send('POST', base, { date: '2025-07-01', minutes: 201 });
    expect(over.statusCode).toBe(409);
    expect(over.json()).toMatchObject({
      code: 'time_limit_exceeded',
      details: { availableMinutes: 200 },
    });
    const [entry] = added.entries;
    const grown = await send('PATCH', `${base}/${entry.id}`, { minutes: 601 });
    expect(grown.json().details).toEqual({ availableMinutes: 600 });
    const full = (await send('PATCH', `${base}/${entry.id}`, { minutes: 600 })).json();
    expect(full).toMatchObject({ totalMinutes: 900, unplacedMinutes: 0 });
    const moved = await send('PATCH', `${base}/${entry.id}`, { date: '2024-06-01' });
    expect(moved.statusCode).toBe(200);
    expect((await send('GET', `/api/games/${id}`)).json().timeSpentMinutes).toBe(900);
  });

  it('refuses to set its undated time, which is what Steam leaves', async () => {
    const id = await create('games', { title: 'Hades' });
    const library = new SqliteSteamLibraryRepository(api.db);
    const update = { videogameId: id, lastPlayedAt: null, entry: true, snapshot: true, day: false };
    await library.apply(OWNER_ID, [{ ...update, minutes: 600 }], '2026-01-20T03:00:00.000Z');
    const refused = await send('PUT', `/api/games/${id}/time-entries/undated`, { minutes: 5 });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().code).toBe('steam_managed');
    expect(await time(`/api/games/${id}/time-entries`)).toMatchObject({ totalMinutes: 600 });
  });
});
