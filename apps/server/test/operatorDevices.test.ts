import { describe, expect, it } from 'vitest';
import type { OperatorDevice } from '../src/push/OperatorDevice.js';
import { connectorHarness } from './support/connectorHarness.js';

const URL = '/api/connector/operator-devices';

describe('GET /api/connector/operator-devices', () => {
  it('gives a connector token the owner devices with their keys and nobody else', async () => {
    const { createToken, call, push, scope, repositories } = await connectorHarness();
    const first = await push.addDevice(1, 'phone');
    const second = await push.addDevice(1, 'laptop');
    await push.addDevice(2, 'friend');
    const { secret } = await createToken(1, 'connector');
    const response = await call('GET', URL, secret);
    expect(response.statusCode).toBe(200);
    const devices = response.json<OperatorDevice[]>();
    expect(devices.map((device) => device.endpoint)).toEqual([first, second]);
    const stored = await scope.run(1, () => repositories.pushSubscriptions.list());
    expect(devices).toEqual(
      stored.map(({ id, endpoint, p256dh, auth }) => ({ id, endpoint, p256dh, auth })),
    );
    expect(Object.keys(devices[0]!).sort()).toEqual(['auth', 'endpoint', 'id', 'p256dh']);
  });

  it('answers an empty list when the owner has no device', async () => {
    const { createToken, call, push } = await connectorHarness();
    await push.addDevice(2);
    const { secret } = await createToken(1, 'connector');
    expect((await call('GET', URL, secret)).json()).toEqual([]);
  });

  it('refuses write and read tokens, even the owner one, and browser sessions', async () => {
    const { app, createToken, call, cookieFor } = await connectorHarness();
    for (const scope of ['write', 'read'] as const) {
      const response = await call('GET', URL, (await createToken(1, scope)).secret);
      expect(response.statusCode, scope).toBe(403);
      expect(response.json()).toMatchObject({ code: 'connector_scope_required' });
    }
    const session = await app.inject({
      method: 'GET',
      url: URL,
      headers: { cookie: await cookieFor(1) },
    });
    expect(session.statusCode).toBe(403);
    expect(session.json()).toMatchObject({ code: 'token_required' });
  });
});
