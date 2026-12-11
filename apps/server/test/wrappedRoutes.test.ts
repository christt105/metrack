import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WrappedSummary, WrappedYearsResponse } from '@metrack/domain';
import { hashSecret } from '../src/auth/hashSecret.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { applyD1Migrations } from './support/d1Migrations.js';

const WRITE = 'mt_test-secret-for-the-wrapped-routes';
const READ = 'mt_test-read-only-secret-for-wrapped';
const auth = { authorization: `Bearer ${WRITE}` };
const BASE = 'http://localhost';
const START = Date.parse('2026-12-06T12:00:00Z');

let miniflare: Miniflare;
let app: ReturnType<typeof createWorkerApp>;
let DB: Awaited<ReturnType<Miniflare['getD1Database']>>;
let reads: string[];
let clock = START;

beforeAll(async () => {
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-wrapped' },
    r2Buckets: ['IMAGES'],
  });
  DB = await miniflare.getD1Database('DB');
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  const spy = {
    prepare: (sql: string) => {
      reads.push(sql);
      return DB.prepare(sql);
    },
    batch: (list: never[]) => DB.batch(list),
  };
  app = createWorkerApp(
    { DB: spy, IMAGES, IMAGE_ENCODED_BY: 'server' } as unknown as WorkerEnv,
    () => new Date(clock),
  );
});

afterAll(async () => {
  await miniflare.dispose();
});

beforeEach(async () => {
  clock = START;
  await DB.batch(
    [
      'DELETE FROM public_render',
      'DELETE FROM api_token',
      'DELETE FROM videogame_playtime_snapshot',
      'DELETE FROM time_entry',
      'DELETE FROM movie_entry',
      'DELETE FROM movie',
      'DELETE FROM user_setting',
      'DELETE FROM user',
      readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
      `INSERT INTO user (id, name, email, created_at, role) VALUES (2, 'Other', NULL, '2026-01-01T00:00:00.000Z', 'normal')`,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'write', '${hashSecret(WRITE)}', 'write', '2026-01-01T00:00:00.000Z')`,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'read', '${hashSecret(READ)}', 'read', '2026-01-01T00:00:00.000Z')`,
      `INSERT INTO movie (id, title, genres, runtime, owner_id) VALUES (2, 'December Movie', '["Acción"]', 120, 1)`,
      `INSERT INTO movie_entry (user_id, movie_id, slug, status, rating, finished_at) VALUES (1, 2, 'december-movie', 'completed', 7, '2025-12-24')`,
      `UPDATE videogame_entry SET last_played_at = '2026-06-01T10:00:00Z', time_spent_minutes = 600 WHERE user_id = 1 AND videogame_id = 1`,
    ].map((sql) => DB.prepare(sql)),
  );
  reads = [];
});

const get = (path: string, headers: Record<string, string> = auth) =>
  app.request(`${BASE}${path}`, { headers });
const notAuth = (sql: string): boolean =>
  !sql.includes('api_token') && !sql.startsWith('SELECT * FROM user WHERE id');
const stored = async (): Promise<unknown[]> =>
  (await DB.prepare('SELECT cache_key FROM public_render ORDER BY cache_key').all()).results.map(
    (row: Record<string, unknown>) => row.cache_key,
  );

describe('GET /api/wrapped', () => {
  it('lists the ready years with dated things, newest first', async () => {
    const response = await get('/api/wrapped');
    expect(response.status).toBe(200);
    expect((await response.json()) as WrappedYearsResponse).toEqual({ years: [2026] });
  });

  it('leaves out the year whose period has not ended', async () => {
    clock = Date.parse('2026-11-30T12:00:00Z');
    expect(await (await get('/api/wrapped')).json()).toEqual({ years: [] });
  });

  it('needs a user and lets a read-only token in', async () => {
    expect((await app.request(`${BASE}/api/wrapped`)).status).toBe(401);
    expect((await get('/api/wrapped', { authorization: `Bearer ${READ}` })).status).toBe(200);
  });
});

describe('GET /api/wrapped/:year', () => {
  it('answers with the summary of the period', async () => {
    const response = await get('/api/wrapped/2026');
    expect(response.status).toBe(200);
    const summary = (await response.json()) as WrappedSummary;
    expect(summary).toMatchObject({ year: 2026, start: '2025-12-01', end: '2026-11-30' });
    expect(summary.totals.movies).toBe(2);
    expect(summary.time.movies.minutes).toBe(120);
    expect(summary.games.playedCount).toBe(1);
    expect(summary.games.hours).toEqual({ periodMinutes: null, lifetimeMinutes: 600 });
    expect(summary.first).toMatchObject({ date: '2025-12-24', item: { title: 'December Movie' } });
    expect(summary.best[0]).toMatchObject({ rating: 7 });
  });

  it('is not found before December 1, without dated things, or for another user', async () => {
    expect((await get('/api/wrapped/2027')).status).toBe(404);
    expect((await get('/api/wrapped/2020')).status).toBe(404);
    expect((await get('/api/wrapped/abc')).status).toBe(400);
    await DB.prepare(
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (2, 'other', '${hashSecret('mt_other-user')}', 'read', '2026-01-01T00:00:00.000Z')`,
    ).run();
    expect((await get('/api/wrapped/2026', { authorization: 'Bearer mt_other-user' })).status).toBe(
      404,
    );
  });

  it('reads the library once, then serves the stored summary with a single read', async () => {
    await get('/api/wrapped/2026');
    const cold = reads.filter(notAuth);
    expect(cold.filter((sql) => sql.startsWith('SELECT'))).toHaveLength(10);
    expect(cold.filter((sql) => sql.includes('time_entry'))).toHaveLength(1);
    expect(cold).toHaveLength(12);
    expect(await stored()).toEqual(['wrapped-2026.json@dev']);
    reads = [];
    const hit = await get('/api/wrapped/2026');
    expect(hit.status).toBe(200);
    const cacheReads = reads.filter(notAuth);
    expect(cacheReads).toHaveLength(1);
    expect(cacheReads[0]).toContain('public_render');
  });

  it('computes again after a write to the library', async () => {
    await get('/api/wrapped/2026');
    const write = await app.request(`${BASE}/api/movies/2`, {
      method: 'PATCH',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ rating: 5 }),
    });
    expect(write.status).toBe(200);
    const summary = (await (await get('/api/wrapped/2026')).json()) as WrappedSummary;
    expect(summary.first?.item.rating).toBe(5);
  });

  it('places the time entries of a book and the rises of a game after a write', async () => {
    await get('/api/wrapped/2026');
    await DB.batch(
      (
        [
          ['2025-11', 300],
          ['2026-05', 420],
        ] as const
      ).map(([month, minutes]) =>
        DB.prepare(
          'INSERT INTO videogame_playtime_snapshot (user_id, videogame_id, month, minutes, recorded_at) VALUES (1, 1, ?, ?, ?)',
        ).bind(month, minutes, `${month}-28T03:00:00.000Z`),
      ),
    );
    const write = await app.request(`${BASE}/api/books/1/time-entries`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ date: '2026-03-01', minutes: 45 }),
    });
    expect(write.status).toBe(201);
    const summary = (await (await get('/api/wrapped/2026')).json()) as WrappedSummary;
    expect(summary.time.books).toBe(45);
    expect(summary.time.games).toBe(120);
    expect(summary.games.hours).toEqual({ periodMinutes: 120, lifetimeMinutes: 600 });
  });

  it('drops the rows another build stored for the same key', async () => {
    await DB.prepare(
      `INSERT INTO public_render (user_id, cache_key, version, rendered_at, content_type, body) VALUES (1, 'wrapped-2026.json@old', 0, 0, 'application/json', '{}')`,
    ).run();
    await get('/api/wrapped/2026');
    expect(await stored()).toEqual(['wrapped-2026.json@dev']);
  });
});

describe('GET /api/wrapped/:year/public', () => {
  it('leaves out what is pending review', async () => {
    await DB.prepare(
      `INSERT INTO movie (id, title, genres, runtime, owner_id) VALUES (3, 'Pending Movie', '[]', 90, 1)`,
    ).run();
    await DB.prepare(
      `INSERT INTO movie_entry (user_id, movie_id, slug, status, finished_at, pending_review) VALUES (1, 3, 'pending-movie', 'completed', '2026-02-02', 1)`,
    ).run();
    const own = (await (await get('/api/wrapped/2026')).json()) as WrappedSummary;
    const response = await get('/api/wrapped/2026/public', { authorization: `Bearer ${READ}` });
    expect(response.status).toBe(200);
    const shown = (await response.json()) as WrappedSummary;
    expect(own.totals.movies).toBe(shown.totals.movies + 1);
    expect(JSON.stringify(shown)).not.toContain('Pending Movie');
  });

  it('is not found before December 1 and refuses a year that is not one', async () => {
    expect((await get('/api/wrapped/2027/public')).status).toBe(404);
    expect((await get('/api/wrapped/abc/public')).status).toBe(400);
    expect((await app.request(`${BASE}/api/wrapped/2026/public`)).status).toBe(401);
  });
});
