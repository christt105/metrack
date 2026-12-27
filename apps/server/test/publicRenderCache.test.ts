import { readFileSync } from 'node:fs';
import type { Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { matchesEtag } from '../src/site/matchesEtag.js';
import { renderEtag } from '../src/site/renderEtag.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { localMiniflare } from './support/localMiniflare.js';

const SECRET = 'mt_test-secret-for-the-render-cache';
const auth = { authorization: `Bearer ${SECRET}` };
const json = { ...auth, 'content-type': 'application/json' };
const BASE = 'http://localhost';

let miniflare: Miniflare;
let app: ReturnType<typeof createWorkerApp>;
let nextBuild: () => ReturnType<typeof createWorkerApp>;
let DB: Awaited<ReturnType<Miniflare['getD1Database']>>;
let reads: string[];
const START = Date.parse('2026-06-01T12:00:00Z');
let clock = START;
const RENDERED_AT = START / 1000;

beforeAll(async () => {
  miniflare = localMiniflare({ d1: 'metrack-render-cache', r2: true });
  DB = await miniflare.getD1Database('DB');
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  const env = { DB, IMAGES, IMAGE_ENCODED_BY: 'server', APP_VERSION: 'v2' } as unknown as WorkerEnv;
  nextBuild = () => createWorkerApp(env, () => new Date(clock));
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
  reads = [];
  clock = START;
  await DB.batch(
    [
      'DELETE FROM public_render',
      'DELETE FROM api_token',
      'DELETE FROM session',
      'DELETE FROM movie_entry',
      'DELETE FROM movie',
      'DELETE FROM user_setting',
      'DELETE FROM user',
      readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'test', '${hashSecret(SECRET)}', 'write', '2026-01-01T00:00:00.000Z')`,
    ].map((sql) => DB.prepare(sql)),
  );
});

const version = async (): Promise<number> =>
  Number((await DB.prepare('SELECT content_version AS v FROM user WHERE id = 1').first())?.v);
const stored = async (): Promise<number> =>
  Number((await DB.prepare('SELECT COUNT(*) AS n FROM public_render').first())?.n);
const get = (path: string, headers: Record<string, string> = {}) =>
  app.request(`${BASE}${path}`, { headers });
const write = (method: string, path: string, body?: unknown) =>
  app.request(`${BASE}${path}`, {
    method,
    headers: json,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('the content version', () => {
  it('goes up once per successful write of the signed-in user', async () => {
    expect(await version()).toBe(0);
    expect((await write('POST', '/api/games', { title: 'First' })).status).toBe(201);
    expect(await version()).toBe(1);
    expect((await write('PATCH', '/api/games/1', { rating: 5 })).status).toBe(200);
    expect(await version()).toBe(2);
  });

  it('stays put for reads, failed writes and anonymous requests', async () => {
    await get('/api/media', auth);
    await get('/u/test/');
    expect((await write('PATCH', '/api/games/999', { rating: 5 })).status).toBe(404);
    expect((await app.request(`${BASE}/api/games`, { method: 'POST', body: '{}' })).status).toBe(
      401,
    );
    expect(await version()).toBe(0);
  });

  it('covers the settings of the public page itself', async () => {
    const before = await version();
    await DB.prepare(
      `INSERT INTO session (id, user_id, created_at, expires_at) VALUES ('${hashSecret(SECRET)}', 1, '2026-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z')`,
    ).run();
    const response = await app.request(`${BASE}/api/settings/public-page`, {
      method: 'PATCH',
      headers: { cookie: `metrack_session=${SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify({ handle: 'test', enabled: false }),
    });
    expect(response.status).toBe(200);
    expect(await version()).toBe(before + 1);
    expect((await get('/u/test/')).status).toBe(404);
  });
});

describe('a public page', () => {
  it('is rendered on a miss, stored and served from the store afterwards', async () => {
    const first = await get('/u/test/');
    expect(first.status).toBe(200);
    expect(await stored()).toBe(1);
    await DB.prepare("UPDATE movie SET title = 'Changed behind the cache' WHERE id = 1").run();
    const second = await get('/u/test/');
    expect(await second.text()).toContain('Sample Movie');
    expect(second.headers.get('cache-control')).toBe('no-cache');
    expect(second.headers.get('content-type')).toBe(first.headers.get('content-type'));
  });

  it('costs no library read on a hit', async () => {
    await get('/u/test/stats');
    reads = [];
    const hit = await get('/u/test/stats');
    expect(hit.status).toBe(200);
    expect(reads).toHaveLength(2);
    expect(reads.every((sql) => sql.includes('public_render'))).toBe(true);
  });

  it('places the Steam hours of a game by year on a miss, within the statements of a free plan request', async () => {
    await DB.batch([
      DB.prepare(
        "UPDATE videogame_entry SET status = 'in_progress', time_spent_minutes = 900 WHERE user_id = 1 AND videogame_id = 1",
      ),
      ...(
        [
          ['2025-12', 300],
          ['2026-05', 900],
        ] as const
      ).map(([month, minutes]) =>
        DB.prepare(
          'INSERT INTO videogame_playtime_snapshot (user_id, videogame_id, month, minutes, recorded_at) VALUES (1, 1, ?, ?, ?)',
        ).bind(month, minutes, `${month}-28T03:00:00.000Z`),
      ),
    ]);
    reads = [];
    const html = await (await get('/u/test/stats')).text();
    expect(reads.length).toBeLessThanOrEqual(50);
    expect(html.slice(0, html.indexOf('data-stats-year="2026"'))).toContain('15,0 h');
    expect(html.slice(html.indexOf('data-stats-year="2026"'))).toContain('10,0 h');
  });

  it('places the time entries of a game by year on a miss, reading them for the page and the summary years', async () => {
    reads = [];
    await get('/u/test/stats');
    const before = reads.length;
    await DB.batch([
      DB.prepare(
        "UPDATE videogame_entry SET status = 'in_progress', time_spent_minutes = 600 WHERE user_id = 1 AND videogame_id = 1",
      ),
      ...(
        [
          ['2025-06-01', 240],
          ['2026-02-01', 360],
        ] as const
      ).map(([date, minutes]) =>
        DB.prepare(
          "INSERT INTO time_entry (user_id, kind, item_id, date, minutes) VALUES (1, 'videogame', 1, ?, ?)",
        ).bind(date, minutes),
      ),
      DB.prepare('UPDATE user SET content_version = content_version + 1 WHERE id = 1'),
    ]);
    reads = [];
    const html = await (await get('/u/test/stats')).text();
    expect(reads.length).toBeLessThanOrEqual(50);
    expect(reads.length).toBeLessThanOrEqual(before);
    expect(reads.filter((sql) => sql.includes('time_entry'))).toHaveLength(2);
    expect(html.slice(0, html.indexOf('data-stats-year="2026"'))).toContain('10,0 h');
    expect(html.slice(html.indexOf('data-stats-year="2026"'))).toContain('6,0 h');
  });

  it('answers 304 to a matching If-None-Match, with a strong ETag of user, version and page', async () => {
    const first = await get('/u/test/');
    const etag = first.headers.get('etag');
    expect(etag).toBe(renderEtag(1, 0, RENDERED_AT, 'home@http://localhost#es@dev.generic-3'));
    expect(etag).not.toMatch(/^W\//);
    const again = await get('/u/test/', { 'if-none-match': etag ?? '' });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    expect(again.headers.get('etag')).toBe(etag);
    expect((await get('/u/test/', { 'if-none-match': '"other"' })).status).toBe(200);
    expect((await get('/u/test/', { 'if-none-match': '*' })).status).toBe(304);
  });

  it('does not answer 304 for a page that is not stored yet', async () => {
    const etag = renderEtag(1, 0, RENDERED_AT, 'index.json');
    expect((await get('/u/test/index.json', { 'if-none-match': etag })).status).toBe(200);
    expect(await stored()).toBe(1);
  });

  it('expires a stored render after a day: it is rendered again with a new ETag', async () => {
    const first = await get('/u/test/');
    const etag = first.headers.get('etag') ?? '';
    clock = START + 23 * 3_600_000;
    expect((await get('/u/test/', { 'if-none-match': etag })).status).toBe(304);
    await DB.prepare("UPDATE movie SET title = 'Changed behind the cache' WHERE id = 1").run();
    clock = START + 24 * 3_600_000;
    const expired = await get('/u/test/', { 'if-none-match': etag });
    expect(expired.status).toBe(200);
    expect(expired.headers.get('etag')).toBe(
      renderEtag(1, 0, RENDERED_AT + 86_400, 'home@http://localhost#es@dev.generic-3'),
    );
    expect(expired.headers.get('etag')).not.toBe(etag);
    expect(await expired.text()).toContain('Changed behind the cache');
    const again = await get('/u/test/', { 'if-none-match': expired.headers.get('etag') ?? '' });
    expect(again.status).toBe(304);
  });

  it('is rebuilt after a write, with a new ETag and the new content', async () => {
    const first = await get('/u/test/movie/1');
    await write('PATCH', '/api/movies/1', { review: 'Rewritten after the first visit' });
    const stale = await get('/u/test/movie/1', {
      'if-none-match': first.headers.get('etag') ?? '',
    });
    expect(stale.status).toBe(200);
    expect(stale.headers.get('etag')).toBe(
      renderEtag(1, 1, RENDERED_AT, 'movie/1@http://localhost#es@dev'),
    );
    expect(await stale.text()).toContain('Rewritten after the first visit');
  });

  it('does not rebuild on write, only on the next visit', async () => {
    await get('/u/test/');
    await write('POST', '/api/games', { title: 'Another' });
    await write('POST', '/api/games', { title: 'And another' });
    expect(await stored()).toBe(1);
    expect(Number((await DB.prepare('SELECT version AS v FROM public_render').first())?.v)).toBe(0);
    await get('/u/test/');
    expect(Number((await DB.prepare('SELECT version AS v FROM public_render').first())?.v)).toBe(2);
    expect(await stored()).toBe(1);
  });

  it('keeps one row per page and never stores a 404', async () => {
    for (const path of ['/u/test/', '/u/test/stats', '/u/test/movie/1', '/u/test/feed.xml']) {
      expect((await get(path)).status).toBe(200);
    }
    expect((await get('/u/test/movie/99')).status).toBe(404);
    expect((await get('/u/nobody/')).status).toBe(404);
    expect(await stored()).toBe(4);
  });

  it('is rendered again by a new build, with another ETag, and the rows of the old build are removed', async () => {
    const first = await get('/u/test/');
    await get('/u/test/stats');
    const etag = first.headers.get('etag') ?? '';
    await DB.prepare("UPDATE movie SET title = 'Changed behind the cache' WHERE id = 1").run();
    expect(await (await get('/u/test/')).text()).toContain('Sample Movie');
    const next = nextBuild();
    const rebuilt = await next.request(`${BASE}/u/test/`, { headers: { 'if-none-match': etag } });
    expect(rebuilt.status).toBe(200);
    expect(await rebuilt.text()).toContain('Changed behind the cache');
    expect(rebuilt.headers.get('etag')).toBe(
      renderEtag(1, 0, RENDERED_AT, 'home@http://localhost#es@v2.generic-3'),
    );
    expect(rebuilt.headers.get('etag')).not.toBe(etag);
    const keys = (
      await DB.prepare('SELECT cache_key FROM public_render ORDER BY cache_key').all()
    ).results.map((row: Record<string, unknown>) => row.cache_key);
    expect(keys).toEqual([
      'home@http://localhost#es@v2.generic-3',
      'stats@wrapped2025@http://localhost#es@dev.generic-3',
    ]);
    const hit = await next.request(`${BASE}/u/test/`, {
      headers: { 'if-none-match': rebuilt.headers.get('etag') ?? '' },
    });
    expect(hit.status).toBe(304);
  });

  it('keeps the feed of each address apart', async () => {
    await get('/u/test/feed.xml');
    const other = await app.request('http://other.example/u/test/feed.xml');
    expect(await other.text()).toContain('http://other.example');
  });

  it('does not let X-Forwarded-Host change the feed or its cache key', async () => {
    const plain = await (await get('/u/test/feed.xml')).text();
    const stored1 = await stored();
    const forged = await get('/u/test/feed.xml', {
      'x-forwarded-host': 'evil.example',
      'x-forwarded-proto': 'https',
    });
    expect(await forged.text()).toBe(plain);
    expect(plain).not.toContain('evil.example');
    expect(await stored()).toBe(stored1);
  });

  it('is rendered again in the new language as soon as the owner changes it, and each language has its own ETag', async () => {
    const spanish = await get('/u/test/');
    expect(await spanish.text()).toContain('<html lang="es"');
    expect(await get('/u/test/')).toHaveProperty('status', 200);
    await DB.prepare("UPDATE user_setting SET language = 'en' WHERE user_id = 1").run();
    const english = await get('/u/test/', { 'if-none-match': spanish.headers.get('etag') ?? '' });
    expect(english.status).toBe(200);
    expect(await english.text()).toContain('<html lang="en"');
    expect(english.headers.get('etag')).toBe(
      renderEtag(1, 0, RENDERED_AT, 'home@http://localhost#en@dev.generic-3'),
    );
    expect(english.headers.get('etag')).not.toBe(spanish.headers.get('etag'));
    expect(await stored()).toBe(1);
    const hit = await get('/u/test/');
    expect(await hit.text()).toContain('<html lang="en"');
    await DB.prepare('UPDATE user_setting SET language = NULL WHERE user_id = 1').run();
    expect(await (await get('/u/test/')).text()).toContain('<html lang="es"');
  });

  it('is not stored when it is over 1 MB, but is still served', async () => {
    await DB.prepare('UPDATE movie_entry SET review = ? WHERE movie_id = 1')
      .bind('x'.repeat(1_100_000))
      .run();
    const response = await get('/u/test/movie/1');
    expect(response.status).toBe(200);
    expect((await response.text()).length).toBeGreaterThan(1_000_000);
    expect(await stored()).toBe(0);
  });
});

describe('the ETag helpers', () => {
  it('match listed, weak and wildcard validators only', () => {
    expect(matchesEtag(null, '"a"')).toBe(false);
    expect(matchesEtag('"b", "a"', '"a"')).toBe(true);
    expect(matchesEtag('W/"a"', '"a"')).toBe(true);
    expect(matchesEtag('*', '"a"')).toBe(true);
    expect(matchesEtag('"ab"', '"a"')).toBe(false);
  });
});

describe('the public yearly summary page', () => {
  const DECEMBER = Date.parse('2026-12-06T12:00:00Z');

  it('is 404 and never stored before its year is ready or when nothing is dated in it', async () => {
    expect((await get('/u/test/wrapped/2026/')).status).toBe(404);
    clock = DECEMBER;
    expect((await get('/u/test/wrapped/2024/')).status).toBe(404);
    expect((await get('/u/test/wrapped/2027/')).status).toBe(404);
    expect(await stored()).toBe(0);
  });

  it('is rendered on a miss, stored under its own key and served with one read afterwards', async () => {
    clock = DECEMBER;
    const first = await get('/u/test/wrapped/2026/');
    expect(first.status).toBe(200);
    expect(await first.text()).toContain('El 2026 de');
    const keys = (
      await DB.prepare('SELECT cache_key FROM public_render ORDER BY cache_key').all()
    ).results.map((row: Record<string, unknown>) => row.cache_key);
    expect(keys).toEqual(['wrapped/2026@http://localhost#es@dev.so-far-2026-12-06']);
    reads = [];
    const hit = await get('/u/test/wrapped/2026');
    expect(hit.status).toBe(200);
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain('public_render');
    const etag = hit.headers.get('etag') ?? '';
    expect((await get('/u/test/wrapped/2026/', { 'if-none-match': etag })).status).toBe(304);
  });

  it('is rebuilt after a write and replaced when another build serves it', async () => {
    clock = DECEMBER;
    await get('/u/test/wrapped/2026/');
    await write('PATCH', '/api/movies/1', { title: 'Renamed after the first visit' });
    const rebuilt = await get('/u/test/wrapped/2026/');
    expect(await rebuilt.text()).toContain('Renamed after the first visit');
    const next = nextBuild();
    expect((await next.request(`${BASE}/u/test/wrapped/2026/`)).status).toBe(200);
    const keys = (
      await DB.prepare('SELECT cache_key FROM public_render ORDER BY cache_key').all()
    ).results.map((row: Record<string, unknown>) => row.cache_key);
    expect(keys).toEqual(['wrapped/2026@http://localhost#es@v2.so-far-2026-12-06']);
  });

  it('does not serve on January 1 the so far page it stored on December 31', async () => {
    clock = Date.parse('2026-12-31T20:00:00Z');
    const running = await get('/u/test/wrapped/2026/');
    expect(await running.text()).toContain('hasta ahora');
    const etag = running.headers.get('etag') ?? '';
    clock = Date.parse('2027-01-01T08:00:00Z');
    const closed = await get('/u/test/wrapped/2026/', { 'if-none-match': etag });
    expect(closed.status).toBe(200);
    expect(await closed.text()).not.toContain('hasta ahora');
    const keys = (
      await DB.prepare('SELECT cache_key FROM public_render ORDER BY cache_key').all()
    ).results.map((row: Record<string, unknown>) => row.cache_key);
    expect(keys).toEqual(['wrapped/2026@http://localhost#es@dev']);
  });

  it('is linked from the statistics page as soon as it is available, without a content change', async () => {
    expect(await (await get('/u/test/stats/')).text()).not.toContain('/u/test/wrapped/2026/');
    clock = DECEMBER;
    expect(await (await get('/u/test/stats/')).text()).toContain('href="/u/test/wrapped/2026/"');
  });
});
