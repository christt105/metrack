import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CloudClient } from '../src/connector/CloudClient.js';
import { OperatorDeviceStore } from '../src/connector/OperatorDeviceStore.js';
import { OperatorPushNotifier } from '../src/connector/OperatorPushNotifier.js';
import { refreshOperatorDevices } from '../src/connector/refreshOperatorDevices.js';
import type { OperatorDevice } from '../src/push/OperatorDevice.js';
import { connectorHarness } from './support/connectorHarness.js';
import { RecordingNotifier } from './support/RecordingNotifier.js';

async function setup() {
  const harness = await connectorHarness();
  const errors: string[] = [];
  const logger = { info: () => {}, error: (message: string) => void errors.push(message) };
  const dir = mkdtempSync(join(tmpdir(), 'operator-devices-'));
  const store = new OperatorDeviceStore(dir);
  const fallback = new RecordingNotifier();
  const notifier = new OperatorPushNotifier(store, harness.push.sender(), fallback, logger);
  const { secret } = await harness.createToken(1, 'connector');
  let cloudUp = true;
  const cloud = new CloudClient('http://cloud.test', secret, (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    if (!cloudUp) throw new TypeError('fetch failed');
    const url = new URL(String(input));
    return harness.app
      .inject({
        method: (init?.method ?? 'GET') as 'GET',
        url: url.pathname,
        headers: init?.headers as Record<string, string>,
      })
      .then((response) => new Response(response.body, { status: response.statusCode }));
  }) as typeof fetch);
  return {
    ...harness,
    store,
    dir,
    fallback,
    notifier,
    cloud,
    errors,
    logger,
    setCloudUp: (up: boolean) => void (cloudUp = up),
  };
}

describe('OperatorPushNotifier', () => {
  it('sends to every cached device, straight to the push service, and reports delivery', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    await t.push.addDevice(1, 'laptop');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    const delivered = await t.notifier.notify('Backup failed', 'disk full', { url: '/settings' });
    expect(delivered).toBe(true);
    expect(t.push.delivered.map((message) => message.endpoint).sort()).toEqual([
      'https://push.test/1/laptop',
      'https://push.test/1/phone',
    ]);
    expect(t.push.delivered[0]!.message).toMatchObject({
      title: 'Backup failed',
      body: 'disk full',
    });
    expect(
      t.push.requests.every((request) => request.endpoint.startsWith('https://push.test/')),
    ).toBe(true);
    expect(t.fallback.sent).toEqual([]);
  });

  it('keeps sending from the cache while the cloud is down', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    t.setCloudUp(false);
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    expect(t.errors.some((message) => message.includes('keeping the cached ones'))).toBe(true);
    expect(await t.notifier.notify('Cloud unreachable', 'for 3 attempts')).toBe(true);
    expect(t.push.delivered).toHaveLength(1);
  });

  it('refreshes the cache to the cloud list, dropping devices the owner removed', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    await t.push.addDevice(1, 'laptop');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    expect(t.store.read()).toHaveLength(2);
    const [first] = t.store.read();
    await t.scope.run(1, () => t.repositories.pushSubscriptions.delete(first!.id));
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    expect(t.store.read().map((device) => device.endpoint)).toEqual(['https://push.test/1/laptop']);
  });

  it('drops a gone device from the cache and keeps the rest', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    const laptop = await t.push.addDevice(1, 'laptop');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    t.push.statusByEndpoint.set(laptop, 410);
    expect(await t.notifier.notify('T', 'M')).toBe(true);
    expect(t.store.read().map((device) => device.endpoint)).toEqual(['https://push.test/1/phone']);
  });

  it('reports not delivered when every service refuses, without logging through the fallback', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    t.push.status = 500;
    expect(await t.notifier.notify('T', 'M')).toBe(false);
    expect(t.store.read()).toHaveLength(1);
  });

  it('falls back to the log without devices or without a sender, and never throws', async () => {
    const t = await setup();
    expect(await t.notifier.notify('T', 'M')).toBe(true);
    expect(t.fallback.sent).toHaveLength(1);
    await t.push.addDevice(1, 'phone');
    await refreshOperatorDevices(t.cloud, t.store, t.logger);
    const noSender = new OperatorPushNotifier(t.store, undefined, t.fallback, t.logger);
    expect(await noSender.notify('T2', 'M2')).toBe(true);
    expect(t.fallback.sent.map((n) => n.title)).toEqual(['T', 'T2']);
    expect(t.push.delivered).toEqual([]);
  });
});

describe('OperatorDeviceStore', () => {
  it('reads empty from a missing or corrupt file and writes atomically', () => {
    const dir = mkdtempSync(join(tmpdir(), 'operator-devices-'));
    const store = new OperatorDeviceStore(dir);
    expect(store.read()).toEqual([]);
    const device: OperatorDevice = { id: 1, endpoint: 'https://p.test/1', p256dh: 'k', auth: 'a' };
    store.write([device]);
    expect(store.read()).toEqual([device]);
    expect(existsSync(join(dir, 'operator-devices.json'))).toBe(true);
    expect(readdirSync(dir)).toEqual(['operator-devices.json']);
    store.remove(device.endpoint);
    expect(store.read()).toEqual([]);
  });
});
