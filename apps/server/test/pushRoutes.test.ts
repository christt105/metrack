import { beforeEach, describe, expect, it } from 'vitest';
import type { User } from '@metrack/domain';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { MAX_PUSH_DEVICES } from '../src/push/MAX_PUSH_DEVICES.js';
import { createSqliteRepositories } from '../src/storage/sqlite/createSqliteRepositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { buildTestApp } from './support/buildTestApp.js';
import { FakePushServices } from './support/FakePushServices.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { PushSubscriber } from './support/PushSubscriber.js';
import type { TestApp } from './support/TestApp.js';

const OWNER: User = { id: 1, name: 'Owner', email: null, role: 'owner' };
const FRIEND: User = { id: 2, name: 'Friend', email: null, role: 'normal' };
const NOW = new Date('2026-12-02T10:00:00.000Z');

const byHeader: Authenticator = {
  userFor: async (headers) =>
    [OWNER, FRIEND].find((u) => u.id === Number(headers.get('x-test-user'))),
};

let app: TestApp;
let push: FakePushServices;
let repositories: ReturnType<typeof createSqliteRepositories>;

async function build(configured = true): Promise<void> {
  const scope = new AsyncUserScope();
  repositories = createSqliteRepositories(openTestDatabase(), scope);
  await repositories.users.create({ name: FRIEND.name, email: null });
  push = await FakePushServices.create(repositories, scope);
  app = buildTestApp({
    appVersion: 'test',
    migrationRunner: { currentVersion: async () => 1 },
    authenticator: byHeader,
    scope,
    push: {
      subscriptions: repositories.pushSubscriptions,
      vapid: configured ? push.vapid : undefined,
      notifierFor: push.notifierFor,
      now: () => NOW,
    },
  });
}

beforeEach(() => build());

const as = (user: User) => ({
  get: (url: string) =>
    app.inject({ method: 'GET', url, headers: { 'x-test-user': String(user.id) } }),
  post: (url: string, payload?: unknown, headers: Record<string, string> = {}) =>
    app.inject({
      method: 'POST',
      url,
      payload,
      headers: { 'x-test-user': String(user.id), ...headers },
    }),
  delete: (url: string) =>
    app.inject({ method: 'DELETE', url, headers: { 'x-test-user': String(user.id) } }),
});

function body(endpoint: string, device = new PushSubscriber()) {
  return { endpoint, keys: { p256dh: device.p256dh, auth: device.auth } };
}

describe('GET /api/push', () => {
  it('gives the public key a browser subscribes with', async () => {
    const response = await as(FRIEND).get('/api/push');
    expect(response.json()).toEqual({ configured: true, publicKey: push.vapid.publicKey });
  });

  it('says push is off without VAPID keys, and the other routes answer 501', async () => {
    await build(false);
    expect((await as(FRIEND).get('/api/push')).json()).toEqual({
      configured: false,
      publicKey: null,
    });
    const subscribe = await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/a'));
    expect(subscribe.statusCode).toBe(501);
    expect(subscribe.json()).toMatchObject({ code: 'push_not_configured' });
    expect((await as(FRIEND).post('/api/push/test', {})).statusCode).toBe(501);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toEqual([]);
  });

  it('needs a signed-in user', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/push' })).statusCode).toBe(401);
  });
});

describe('subscribing', () => {
  it('stores the subscription with a label from the user agent, and lists it without secrets', async () => {
    const device = new PushSubscriber();
    const created = await as(FRIEND).post(
      '/api/push/subscriptions',
      body('https://push.test/a', device),
      {
        'user-agent':
          'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
      },
    );
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({
      id: expect.any(Number),
      label: 'Chrome on Android',
      createdAt: NOW.toISOString(),
      lastSuccessAt: null,
    });
    const listed = await as(FRIEND).get('/api/push/devices');
    expect(listed.json()).toEqual([created.json()]);
    for (const secret of ['https://push.test/a', device.p256dh, device.auth]) {
      expect(listed.body).not.toContain(secret);
    }
    expect((await as(OWNER).get('/api/push/devices')).json()).toEqual([]);
  });

  it('is idempotent for one endpoint and moves it to the user who subscribes with it now', async () => {
    const first = await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/a'));
    const again = await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/a'));
    expect(again.json().id).toBe(first.json().id);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toHaveLength(1);

    const taken = await as(OWNER).post('/api/push/subscriptions', body('https://push.test/a'));
    expect(taken.statusCode).toBe(201);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toEqual([]);
    expect((await as(OWNER).get('/api/push/devices')).json()).toHaveLength(1);
  });

  it('refuses what is not a push subscription', async () => {
    const good = body('https://push.test/a');
    const bad = [
      { ...good, endpoint: 'http://push.test/a' },
      { ...good, endpoint: 'not a url' },
      { ...good, endpoint: 'https://user:pw@push.test/a' },
      { ...good, keys: { ...good.keys, p256dh: 'AAAA' } },
      { ...good, keys: { ...good.keys, auth: 'AAAA' } },
      { ...good, keys: { ...good.keys, auth: '!!!' } },
    ];
    for (const payload of bad) {
      expect((await as(FRIEND).post('/api/push/subscriptions', payload)).statusCode).toBe(400);
    }
    expect(
      (await as(FRIEND).post('/api/push/subscriptions', { endpoint: good.endpoint })).statusCode,
    ).toBe(400);
    expect(
      (await as(FRIEND).post('/api/push/subscriptions', { ...good, extra: 1 })).statusCode,
    ).toBe(400);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toEqual([]);
  });

  it(`allows ${MAX_PUSH_DEVICES} devices per user and still lets a known one update`, async () => {
    for (let i = 0; i < MAX_PUSH_DEVICES; i += 1) {
      expect(
        (await as(FRIEND).post('/api/push/subscriptions', body(`https://push.test/${i}`)))
          .statusCode,
      ).toBe(201);
    }
    const extra = await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/extra'));
    expect(extra.statusCode).toBe(409);
    expect(extra.json()).toMatchObject({ code: 'too_many_devices' });
    expect(
      (await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/3'))).statusCode,
    ).toBe(201);
    expect(
      (await as(OWNER).post('/api/push/subscriptions', body('https://push.test/extra'))).statusCode,
    ).toBe(201);
  });
});

describe('removing devices', () => {
  it('unsubscribes by endpoint, for the own devices only and without an error when unknown', async () => {
    await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/a'));
    const stranger = await as(OWNER).post('/api/push/unsubscribe', {
      endpoint: 'https://push.test/a',
    });
    expect(stranger.statusCode).toBe(204);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toHaveLength(1);

    expect(
      (await as(FRIEND).post('/api/push/unsubscribe', { endpoint: 'https://push.test/a' }))
        .statusCode,
    ).toBe(204);
    expect(
      (await as(FRIEND).post('/api/push/unsubscribe', { endpoint: 'https://push.test/a' }))
        .statusCode,
    ).toBe(204);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toEqual([]);
  });

  it('deletes a device by id, and answers 404 for one that is not the own', async () => {
    const mine = (
      await as(FRIEND).post('/api/push/subscriptions', body('https://push.test/a'))
    ).json();
    expect((await as(OWNER).delete(`/api/push/devices/${mine.id}`)).statusCode).toBe(404);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toHaveLength(1);
    expect((await as(FRIEND).delete(`/api/push/devices/${mine.id}`)).statusCode).toBe(204);
    expect((await as(FRIEND).delete(`/api/push/devices/${mine.id}`)).statusCode).toBe(404);
  });
});

describe('POST /api/push/test', () => {
  it('sends a test notification to every device of the user and counts the accepted ones', async () => {
    const phone = await push.addDevice(2, 'phone');
    const laptop = await push.addDevice(2, 'laptop');
    await push.addDevice(1, 'owner');
    push.statusByEndpoint.set(laptop, 410);
    const response = await as(FRIEND).post('/api/push/test', {
      title: 'Prueba',
      message: 'Funciona en este dispositivo.',
    });
    expect(response.json()).toEqual({ devices: 2, delivered: 1 });
    expect(push.delivered).toEqual([
      {
        endpoint: phone,
        message: { title: 'Prueba', body: 'Funciona en este dispositivo.', tag: 'metrack-test' },
      },
    ]);
    expect((await as(FRIEND).get('/api/push/devices')).json()).toHaveLength(1);
  });

  it('works with an empty body, with a default text, and reports no devices', async () => {
    expect((await as(FRIEND).post('/api/push/test', {})).json()).toEqual({
      devices: 0,
      delivered: 0,
    });
    await push.addDevice(2);
    expect((await as(FRIEND).post('/api/push/test', {})).json()).toEqual({
      devices: 1,
      delivered: 1,
    });
    expect(push.delivered[0]!.message.title).toBe('metrack');
  });
});
