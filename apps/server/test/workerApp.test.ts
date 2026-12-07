import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { createWorkerHandler } from '../src/worker/createWorkerHandler.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import { createWorkerServices } from '../src/worker/createWorkerServices.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { WorkerUrlGuard } from '../src/worker/WorkerUrlGuard.js';
import { solidImage } from './support/sampleImages.js';
import { applyD1Migrations } from './support/d1Migrations.js';

const SECRET = 'mt_test-secret-for-the-worker';
const CONNECTOR_SECRET = 'mt_test-connector-secret';

let miniflare: Miniflare;
let app: ReturnType<typeof createWorkerApp>;

beforeAll(async () => {
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-test' },
    r2Buckets: ['IMAGES'],
  });
  const DB = await miniflare.getD1Database('DB');
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  const seed = [
    readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
    `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'test', '${hashSecret(SECRET)}', 'write', '2026-01-01T00:00:00.000Z')`,
    `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(CONNECTOR_SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
    `UPDATE user_setting SET jellyfin_user = 'owner-jf' WHERE user_id = 1`,
  ];
  await DB.batch(seed.map((sql) => DB.prepare(sql)));
  app = createWorkerApp({ DB, IMAGES, IMAGE_ENCODED_BY: 'server' } as unknown as WorkerEnv);
});

afterAll(async () => {
  await miniflare.dispose();
});

describe('Worker assets and image limits', () => {
  const asset = (answer: Response) => {
    const requested: string[] = [];
    const env = {
      ASSETS: {
        fetch: async (request: Request) => {
          requested.push(new URL(request.url).pathname);
          return answer;
        },
      },
    } as unknown as WorkerEnv;
    return { env, requested };
  };
  const context = {} as never;

  it('serves a hit under /assets as it is on a public host', async () => {
    const { env, requested } = asset(
      new Response('console.log(1)', { headers: { 'content-type': 'text/javascript' } }),
    );
    const response = await createWorkerHandler().fetch(
      new Request('https://worker.example/assets/app.js'),
      env,
      context,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log(1)');
    expect(requested).toEqual(['/assets/app.js']);
  });

  it.each(['DEV_LOGIN', 'METRACK_FAKE_PROVIDERS'])(
    'rejects requests to a public host when %s is enabled',
    async (flag) => {
      const { env, requested } = asset(new Response('asset'));
      env[flag] = 'true';
      const worker = createWorkerHandler();
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        for (const path of ['/', '/assets/app.js', '/u/test/', '/api/auth/dev-users']) {
          const response = await worker.fetch(
            new Request(`https://worker.example${path}`),
            env,
            context,
          );
          expect(response.status).toBe(500);
        }
        expect(error).toHaveBeenCalledTimes(4);
        expect(error).toHaveBeenCalledWith(expect.stringContaining('worker.example'));
        expect(requested).toEqual([]);
      } finally {
        error.mockRestore();
      }
    },
  );

  it.each(['localhost', '127.0.0.1'])('accepts test mode on %s', async (host) => {
    const { env } = asset(new Response('asset'));
    env.DEV_LOGIN = 'true';
    env.METRACK_FAKE_PROVIDERS = 'true';
    const response = await createWorkerHandler().fetch(
      new Request(`http://${host}:4321/assets/app.js`),
      env,
      context,
    );
    expect(response.status).toBe(200);
  });

  it('answers a missing asset with an uncached JSON 404, never index.html', async () => {
    const { env } = asset(
      new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }),
    );
    const response = await createWorkerHandler().fetch(
      new Request('http://localhost/assets/old.js'),
      env,
      context,
    );
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toEqual({ error: 'Not found', code: 'not_found' });
  });

  it('reports the configured image dimension limit', async () => {
    const limited = createWorkerApp({
      DB: (await miniflare.getD1Database('DB')) as never,
      IMAGES: (await miniflare.getR2Bucket('IMAGES')) as never,
      IMAGE_MAX_DIMENSION: '1234',
    } as unknown as WorkerEnv);
    const usage = await limited.request('http://localhost/api/images/usage', { headers: auth });
    expect(await usage.json()).toMatchObject({ maxDimension: 1234 });
  });
});

describe('Worker robots.txt', () => {
  it('answers /robots.txt itself, as plain text, ahead of the assets binding', async () => {
    const env = {
      DB: await miniflare.getD1Database('DB'),
      IMAGES: await miniflare.getR2Bucket('IMAGES'),
      ASSETS: { fetch: async () => new Response('<!doctype html>') },
    } as unknown as WorkerEnv;
    const response = await createWorkerHandler().fetch(
      new Request('https://worker.example/robots.txt'),
      env,
      {} as never,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    const groups = (await response.text()).trim().split('\n\n');
    const preview = groups.find((group) => group.includes('User-agent: Twitterbot'))!;
    expect(preview).toContain('Allow: /u/');
    expect(preview).toContain('Disallow: /api/');
    expect(preview).not.toContain('Disallow: /u/');
    expect(groups.find((group) => group.includes('User-agent: Slackbot-LinkExpanding'))).toBe(
      preview,
    );
    expect(groups.at(-1)).toBe('User-agent: *\nDisallow: /u/\nDisallow: /api/');
  });

  it('ignores X-Forwarded-Host when linking the public feed', async () => {
    const env = {
      DB: await miniflare.getD1Database('DB'),
      IMAGES: await miniflare.getR2Bucket('IMAGES'),
    } as unknown as WorkerEnv;
    const worker = createWorkerHandler();
    const answer = (headers: Record<string, string>) =>
      worker.fetch(
        new Request('https://worker.example/u/nobody/feed.xml', { headers }),
        env,
        {} as never,
      );
    const plain = await answer({});
    const forged = await answer({ 'x-forwarded-host': 'evil.example' });
    expect(forged.status).toBe(plain.status);
    expect(await forged.text()).toBe(await plain.text());
  });
});

const auth = { authorization: `Bearer ${SECRET}` };

describe('Worker app over D1 and R2', () => {
  it('blocks outgoing HTTP requests with fake providers enabled', async () => {
    const env = {
      DB: await miniflare.getD1Database('DB'),
      IMAGES: await miniflare.getR2Bucket('IMAGES'),
      METRACK_FAKE_PROVIDERS: 'true',
    } as unknown as WorkerEnv;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
    try {
      const { fetchFn } = createWorkerServices(env);
      await expect(fetchFn('https://provider.example/search')).rejects.toThrow(
        'Worker test mode blocked an outgoing request to https://provider.example',
      );
      expect(fetch).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledOnce();
    } finally {
      error.mockRestore();
      fetch.mockRestore();
    }
  });

  it('reports the schema version from the applied migrations table', async () => {
    const response = await app.request('http://localhost/api/health');
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      schemaVersion: 0,
      features: { backups: false },
    });
  });

  it('signs in with a personal API token and lists the seeded titles', async () => {
    expect(
      await (await app.request('http://localhost/api/auth/me', { headers: auth })).json(),
    ).toMatchObject({
      id: 1,
      role: 'owner',
    });
    const page = (await (
      await app.request('http://localhost/api/media', { headers: auth })
    ).json()) as {
      total: number;
    };
    expect(page.total).toBe(5);
    expect((await app.request('http://localhost/api/media')).status).toBe(401);
  });

  it('lists the episode numbers of a season over D1 when there is no TMDB client', async () => {
    const response = await app.request('http://localhost/api/seasons/1/episodes', {
      headers: auth,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { source: string; episodes: unknown[] };
    expect(body.source).toBe('numbers');
    expect(body.episodes).toHaveLength(8);
    expect(
      (await app.request('http://localhost/api/seasons/99/episodes', { headers: auth })).status,
    ).toBe(404);
  });

  it('adds and edits a hand-added title', async () => {
    const created = await app.request('http://localhost/api/games', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Added by hand' }),
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: number };
    const edited = await app.request(`http://localhost/api/games/${id}`, {
      method: 'PATCH',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'completed', rating: 6 }),
    });
    expect(await edited.json()).toMatchObject({ status: 'completed', rating: 6 });
  });

  it('accepts a WebP upload only, always validated and never re-encoded', async () => {
    const webp = await solidImage(20, 10, 'webp');
    const ok = await app.request('http://localhost/api/images', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'image/webp' },
      body: webp as Uint8Array<ArrayBuffer>,
    });
    expect(ok.status).toBe(201);
    const uploaded = (await ok.json()) as {
      ref: string;
      byteSize: number;
      usage: { imageEncoding: string };
    };
    expect(uploaded.byteSize).toBe(webp.length);
    expect(uploaded.usage.imageEncoding).toBe('client');
    const served = await app.request(`http://localhost${uploaded.ref}`, { headers: auth });
    expect(Buffer.from(await served.arrayBuffer()).equals(webp)).toBe(true);
    const png = await app.request('http://localhost/api/images', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'image/png' },
      body: (await solidImage(10, 10, 'png')) as Uint8Array<ArrayBuffer>,
    });
    expect(png.status).toBe(400);
  });

  it('serves the public page, its feed and the account export', async () => {
    const page = await app.request('http://localhost/u/test/');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Sample Movie');
    expect((await app.request('http://localhost/u/test/feed.xml')).status).toBe(200);
    const data = await app.request('http://localhost/api/account/export/data', { headers: auth });
    expect(data.status).toBe(200);
    expect(await data.json()).toMatchObject({ format: 1, user: { id: 1 } });
    const archive = await app.request('http://localhost/api/account/export', { headers: auth });
    expect(archive.status).toBe(404);
  });

  it('has no provider for movies without a TMDB key, and no sync or backup routes', async () => {
    const search = await app.request('http://localhost/api/search?type=movie&q=matrix', {
      headers: auth,
    });
    expect(await search.json()).toMatchObject({ code: 'provider_not_configured' });
    expect((await app.request('http://localhost/api/backups', { headers: auth })).status).toBe(404);
  });
});

describe('Worker push routes', () => {
  it('registers the push routes behind a browser session', async () => {
    const withToken = await app.request('http://localhost/api/push', { headers: auth });
    expect(withToken.status).toBe(403);
    const anonymous = await app.request('http://localhost/api/push/unsubscribe', {
      method: 'POST',
    });
    expect(anonymous.status).toBe(401);
  });

  it('has no routes for the retired ntfy topic', async () => {
    const post = await app.request('http://localhost/api/settings/ntfy-topic', {
      method: 'POST',
      headers: auth,
    });
    expect(post.status).toBe(404);
  });
});

describe('WorkerUrlGuard', () => {
  const guard = new WorkerUrlGuard();
  it.each(['https://covers.example.com/a.jpg', 'http://example.org/b.png'])(
    'allows %s',
    async (url) => {
      await expect(guard.check(new URL(url))).resolves.toBeUndefined();
    },
  );
  it.each([
    'ftp://example.com/a.png',
    'http://127.0.0.1/a.png',
    'http://[::1]/a.png',
    'http://localhost/a.png',
    'http://printer.local/a.png',
    'http://intranet/a.png',
  ])('refuses %s', async (url) => {
    await expect(guard.check(new URL(url))).rejects.toMatchObject({ code: 'url_not_allowed' });
  });
});

describe('Worker connector routes over D1', () => {
  const connector = { authorization: `Bearer ${CONNECTOR_SECRET}` };
  const read = async (path: string) =>
    (await app.request(`http://localhost/api/connector${path}`, { headers: connector })).json();

  it('applies a plan without interactive transactions and bumps the content version', async () => {
    expect(await read('/users')).toEqual([
      { id: 1, name: expect.any(String), jellyfinUser: 'owner-jf' },
    ]);
    const before = (await read('/users/1/sync-state')) as {
      contentVersion: number;
      state: { movies: unknown[] };
    };
    const plan = {
      movies: [
        {
          action: 'create',
          movieId: null,
          jellyfinId: 'jf-connector',
          tmdbId: 603,
          title: 'Connector Movie',
          year: 1999,
          startedAt: '2026-01-01',
          finishedAt: '2026-01-01',
          rewatches: [],
          missingRating: true,
        },
      ],
      series: [],
      unlinked: [],
    };
    const post = (contentVersion: number) =>
      app.request('http://localhost/api/connector/users/1/sync', {
        method: 'POST',
        headers: { ...connector, 'content-type': 'application/json' },
        body: JSON.stringify({ contentVersion, plan }),
      });
    const stale = await post(before.contentVersion + 5);
    expect(stale.status).toBe(409);
    const applied = await post(before.contentVersion);
    expect(applied.status).toBe(200);
    expect(await applied.json()).toMatchObject({ result: { moviesCreated: 1 } });
    const after = (await read('/users/1/sync-state')) as {
      contentVersion: number;
      state: { movies: unknown[] };
    };
    expect(after.contentVersion).toBeGreaterThan(before.contentVersion);
    expect(after.state.movies).toHaveLength(before.state.movies.length + 1);
  });

  it('refuses the connector token outside /api/connector', async () => {
    const response = await app.request('http://localhost/api/media', { headers: connector });
    expect(response.status).toBe(403);
  });
});
