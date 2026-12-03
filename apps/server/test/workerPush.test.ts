import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { PushSubscriber } from './support/PushSubscriber.js';

const CONNECTOR_SECRET = 'mt_test-connector-secret';

let miniflare: Miniflare;
let env: Record<string, unknown>;
let app: ReturnType<typeof createWorkerApp>;
let bare: ReturnType<typeof createWorkerApp>;
let device: PushSubscriber;
let pushed: { url: string; message: { title: string; body: string } }[];
let status: number;

beforeAll(async () => {
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-push' },
    r2Buckets: ['IMAGES'],
  });
  const DB = await miniflare.getD1Database('DB');
  const IMAGES = await miniflare.getR2Bucket('IMAGES');
  await applyD1Migrations(DB);
  await DB.batch(
    [
      readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8'),
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(CONNECTOR_SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
    ].map((sql) => DB.prepare(sql)),
  );
  const vapid = await generateVapidKeys();
  env = {
    DB,
    IMAGES,
    DEV_LOGIN: 'true',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'mailto:ops@example.com',
  };
  app = createWorkerApp(env as unknown as WorkerEnv);
  bare = createWorkerApp({ DB, IMAGES, DEV_LOGIN: 'true' } as unknown as WorkerEnv);
});

afterAll(async () => {
  await miniflare.dispose();
});

beforeEach(async () => {
  device = new PushSubscriber();
  pushed = [];
  status = 201;
  vi.spyOn(globalThis, 'fetch').mockImplementation((async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    pushed.push({
      url: String(input),
      message: JSON.parse(device.decrypt(init?.body as Uint8Array)),
    });
    return new Response(null, { status });
  }) as typeof fetch);
  const DB = env.DB as Awaited<ReturnType<Miniflare['getD1Database']>>;
  await DB.prepare('DELETE FROM push_subscription').run();
});

async function cookie(application: typeof app): Promise<string> {
  const response = await application.request('http://localhost/api/auth/dev-login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId: 1 }),
  });
  return (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

const json = (headers: Record<string, string>) => ({
  ...headers,
  'content-type': 'application/json',
});

async function subscribe(session: string): Promise<Response> {
  return app.request('http://localhost/api/push/subscriptions', {
    method: 'POST',
    headers: json({ cookie: session }),
    body: JSON.stringify({
      endpoint: 'https://push.example/device-1',
      keys: { p256dh: device.p256dh, auth: device.auth },
    }),
  });
}

describe('Web Push in the Worker over D1', () => {
  it('subscribes a device, sends a test notification to it and lists it without secrets', async () => {
    const session = await cookie(app);
    const status = await app.request('http://localhost/api/push', { headers: { cookie: session } });
    expect(await status.json()).toEqual({
      configured: true,
      publicKey: env.VAPID_PUBLIC_KEY,
    });
    expect((await subscribe(session)).status).toBe(201);

    const test = await app.request('http://localhost/api/push/test', {
      method: 'POST',
      headers: json({ cookie: session }),
      body: JSON.stringify({ title: 'Hola', message: 'Funciona' }),
    });
    expect(await test.json()).toEqual({ devices: 1, delivered: 1 });
    expect(pushed).toEqual([
      {
        url: 'https://push.example/device-1',
        message: { title: 'Hola', body: 'Funciona', tag: 'metrack-test' },
      },
    ]);
    const devices = await app.request('http://localhost/api/push/devices', {
      headers: { cookie: session },
    });
    const text = await devices.text();
    expect(JSON.parse(text)).toEqual([
      expect.objectContaining({ label: 'Unknown device', lastSuccessAt: expect.any(String) }),
    ]);
    expect(text).not.toContain(device.auth);
  });

  it('delivers what the connector sends to every device of the user, and users with devices are the alert users', async () => {
    const session = await cookie(app);
    const connector = { authorization: `Bearer ${CONNECTOR_SECRET}` };
    const alertUsers = () =>
      app.request('http://localhost/api/connector/alert-users', { headers: connector });
    expect(await (await alertUsers()).json()).toEqual([]);
    await subscribe(session);
    expect(await (await alertUsers()).json()).toEqual([{ id: 1, name: expect.any(String) }]);

    const response = await app.request('http://localhost/api/connector/users/1/push', {
      method: 'POST',
      headers: json(connector),
      body: JSON.stringify({ title: 'Lupin', message: 'Tomorrow', url: '/seasons/3' }),
    });
    expect(await response.json()).toEqual({ delivered: true });
    expect(pushed[0]!.message).toEqual({ title: 'Lupin', body: 'Tomorrow', url: '/seasons/3' });
    const state = await app.request('http://localhost/api/connector/users/1/release-state', {
      headers: connector,
    });
    expect(Object.keys(await state.json())).not.toContain('ntfyTopic');
  });

  it('forgets a subscription the push service answers 410 for', async () => {
    const session = await cookie(app);
    await subscribe(session);
    status = 410;
    const response = await app.request('http://localhost/api/connector/users/1/push', {
      method: 'POST',
      headers: json({ authorization: `Bearer ${CONNECTOR_SECRET}` }),
      body: JSON.stringify({ title: 'T', message: 'M' }),
    });
    expect(await response.json()).toEqual({ delivered: false });
    const devices = await app.request('http://localhost/api/push/devices', {
      headers: { cookie: session },
    });
    expect(await devices.json()).toEqual([]);
  });

  it('says push is off without VAPID variables', async () => {
    const session = await cookie(bare);
    const response = await bare.request('http://localhost/api/push', {
      headers: { cookie: session },
    });
    expect(await response.json()).toEqual({ configured: false, publicKey: null });
    const test = await bare.request('http://localhost/api/push/test', {
      method: 'POST',
      headers: json({ cookie: session }),
      body: '{}',
    });
    expect(test.status).toBe(501);
  });
});
