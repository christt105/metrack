import type { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import { createWorkerServices } from '../src/worker/createWorkerServices.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import type { WorkerServices } from '../src/worker/WorkerServices.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { localMiniflare } from './support/localMiniflare.js';
import { PushSubscriber } from './support/PushSubscriber.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';

const SECRET = 'mt_test-community-connector';
const NOW = Date.parse('2026-12-21T12:00:00.000Z');
const HOUR_MS = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * HOUR_MS).toISOString();

let miniflare: Miniflare;
let DB: D1Database;
let app: ReturnType<typeof createWorkerApp>;
let services: WorkerServices;
let cookie: string;
let pushed: { endpoint: string; message: Record<string, unknown> }[];
const counter = new SubrequestCounter();
const devices = new Map<string, PushSubscriber>();

const run = (sql: string) => DB.prepare(sql).run();
const json = (headers: Record<string, string>) => ({
  ...headers,
  'content-type': 'application/json',
});

async function call(): Promise<unknown> {
  counter.reset();
  const response = await app.request('http://localhost/api/connector/maintenance/community-push', {
    method: 'POST',
    headers: { authorization: `Bearer ${SECRET}` },
  });
  expect(response.status).toBe(200);
  return response.json();
}

const settings = async (patch: Record<string, boolean>) =>
  (
    await app.request('http://localhost/api/settings', {
      method: 'PATCH',
      headers: json({ cookie }),
      body: JSON.stringify(patch),
    })
  ).json();

beforeAll(async () => {
  miniflare = localMiniflare({ d1: 'metrack-community-push', r2: true });
  DB = (await miniflare.getD1Database('DB')) as unknown as D1Database;
  await applyD1Migrations(DB);
  await DB.batch(
    [
      readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(SECRET)}', 'connector', 'x')`,
      "INSERT INTO user (id, name, created_at, handle, onboarded_at) VALUES (2, 'Ana', 'x', 'ana', 'x')",
      'INSERT INTO user_setting (user_id, public_page) VALUES (2, 1)',
      "INSERT INTO movie_entry (user_id, movie_id, status) VALUES (2, 1, 'completed')",
    ].map((sql) => DB.prepare(sql)),
  );
  const vapid = await generateVapidKeys();
  const env = {
    DB: counter.database(DB),
    IMAGES: await miniflare.getR2Bucket('IMAGES'),
    DEV_LOGIN: 'true',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'mailto:ops@example.com',
  } as unknown as WorkerEnv;
  const now = () => new Date(NOW);
  services = createWorkerServices(env, now);
  app = createWorkerApp(env, now, services);
  const login = await app.request('http://localhost/api/auth/dev-login', {
    method: 'POST',
    headers: json({}),
    body: JSON.stringify({ userId: 1 }),
  });
  cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  for (const name of ['phone', 'laptop']) {
    const endpoint = `https://push.example/${name}`;
    const device = new PushSubscriber();
    devices.set(endpoint, device);
    const saved = await app.request('http://localhost/api/push/subscriptions', {
      method: 'POST',
      headers: json({ cookie }),
      body: JSON.stringify({ endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }),
    });
    expect(saved.ok).toBe(true);
  }
}, 60_000);

afterAll(async () => {
  vi.restoreAllMocks();
  await miniflare.dispose();
});

beforeEach(() => {
  pushed = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    counter.fetch += 1;
    const endpoint = String(input);
    const body = devices.get(endpoint)!.decrypt(init?.body as Uint8Array);
    pushed.push({ endpoint, message: JSON.parse(body) });
    return new Response(null, { status: 201 });
  }) as typeof fetch);
});

const comment = () =>
  run(
    `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at) VALUES (1, 'movie', 1, 2, 'Great', '${ago(1)}')`,
  );

describe('community notifications on the Worker over D1', { timeout: 30_000 }, () => {
  it('sends one user per call to every device within a few statements', async () => {
    expect(await call()).toEqual({ processed: 0, more: false });
    expect(counter.fetch).toBe(0);
    const idle = counter.billed;
    expect(idle).toBeLessThanOrEqual(5);

    await comment();
    const followed = await app.request('http://localhost/api/community/follows/2', {
      method: 'PUT',
      headers: { cookie },
    });
    expect(followed.status).toBe(204);
    await run(`UPDATE follow SET created_at = '${ago(5)}'`);
    await run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at) VALUES (2, 'finished', 'movie', 1, '2026-12-21', '${ago(2)}')`,
    );
    expect(await call()).toEqual({ processed: 1, more: true });
    expect(pushed.map(({ endpoint }) => endpoint).sort()).toEqual([...devices.keys()].sort());
    for (const { message } of pushed) {
      expect(message).toMatchObject({
        title: expect.stringMatching(/^Ana comentó tu reseña de /),
        body: '«Great»',
        tag: 'community-comments',
        url: '/people/test/movies/1',
      });
    }
    expect(counter.fetch).toBe(2);
    expect(counter.billed).toBeLessThanOrEqual(15);

    pushed.length = 0;
    expect(await call()).toEqual({ processed: 1, more: true });
    expect(pushed).toHaveLength(2);
    expect(pushed[0]?.message).toMatchObject({ title: 'Novedades de Ana', tag: 'community-2' });
    expect(counter.billed).toBeLessThanOrEqual(15);
    expect(await call()).toEqual({ processed: 0, more: false });
  });

  it('respects the settings the user saves', async () => {
    expect(await settings({ commentAlerts: false, communityAlerts: false })).toMatchObject({
      commentAlerts: false,
      communityAlerts: false,
      reviewAlerts: true,
    });
    await comment();
    expect(await call()).toEqual({ processed: 0, more: false });
    expect(await settings({ commentAlerts: true })).toMatchObject({
      commentAlerts: true,
      communityAlerts: false,
    });
    expect(await call()).toEqual({ processed: 1, more: true });
  });

  it('leaves the sending to the connector until it goes silent, and then sends from the tick', async () => {
    vi.spyOn(console, 'info').mockReturnValue();
    vi.spyOn(console, 'log').mockReturnValue();
    const community = () => pushed.filter(({ message }) => message.tag === 'community-comments');
    await comment();
    await services.scheduled.run(NOW);
    expect(community()).toEqual([]);
    await run(`UPDATE api_token SET last_used_at = '${ago(30)}'`);
    counter.reset();
    await services.scheduled.run(NOW);
    expect(community()).toHaveLength(2);
    expect(counter.billed).toBeLessThanOrEqual(50);
  });
});
