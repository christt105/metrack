import { beforeEach, describe, expect, it } from 'vitest';
import { LogNotifier } from '../src/notify/LogNotifier.js';
import { PushNotifier } from '../src/push/PushNotifier.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { createSqliteRepositories } from '../src/storage/sqlite/createSqliteRepositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { FakePushServices } from './support/FakePushServices.js';
import { openTestDatabase } from './support/openTestDatabase.js';

const NOW = new Date('2026-12-02T10:00:00.000Z');

let scope: AsyncUserScope;
let repositories: Repositories;
let push: FakePushServices;
let errors: string[];

beforeEach(async () => {
  scope = new AsyncUserScope();
  repositories = createSqliteRepositories(openTestDatabase(), scope);
  await repositories.users.create({ name: 'Friend', email: null });
  errors = [];
  push = await FakePushServices.create(repositories, scope, {
    info: () => {},
    error: (message) => void errors.push(message),
  });
});

function notifier(userId: number, fallback?: LogNotifier): PushNotifier {
  return new PushNotifier(
    userId,
    repositories.pushSubscriptions,
    scope,
    push.sender(),
    { info: () => {}, error: (message) => void errors.push(message) },
    fallback,
    () => NOW,
  );
}

const devicesOf = (userId: number) =>
  scope.run(userId, () => repositories.pushSubscriptions.list());

describe('PushNotifier', () => {
  it('sends to every device of the user and only theirs, and records the success', async () => {
    await push.addDevice(1, 'owner-phone');
    const phone = await push.addDevice(2, 'phone');
    const laptop = await push.addDevice(2, 'laptop');
    const delivered = await notifier(2).notify('Lupin, season 2', 'Premieres tomorrow', {
      imageUrl: 'https://image.tmdb.org/p.jpg',
      url: '/seasons/9',
      tag: 'season-9-releases_tomorrow',
    });
    expect(delivered).toBe(true);
    expect(push.delivered.map((d) => d.endpoint).sort()).toEqual([laptop, phone].sort());
    expect(push.delivered[0]!.message).toEqual({
      title: 'Lupin, season 2',
      body: 'Premieres tomorrow',
      image: 'https://image.tmdb.org/p.jpg',
      url: '/seasons/9',
      tag: 'season-9-releases_tomorrow',
    });
    expect((await devicesOf(2)).map((d) => d.lastSuccessAt)).toEqual([
      NOW.toISOString(),
      NOW.toISOString(),
    ]);
    expect((await devicesOf(1))[0]!.lastSuccessAt).toBeNull();
  });

  it('counts a delivery when at least one device accepted, and keeps the ones that failed for now', async () => {
    const phone = await push.addDevice(2, 'phone');
    const laptop = await push.addDevice(2, 'laptop');
    push.statusByEndpoint.set(laptop, 503);
    expect(await notifier(2).notify('T', 'M')).toBe(true);
    expect(push.delivered.map((d) => d.endpoint)).toEqual([phone]);
    expect(await devicesOf(2)).toHaveLength(2);
    expect(errors).toEqual(['push service responded with status 503']);
  });

  it('is not delivered when every device refuses', async () => {
    await push.addDevice(2);
    push.status = 500;
    expect(await notifier(2).notify('T', 'M')).toBe(false);
    expect(await devicesOf(2)).toHaveLength(1);
  });

  it('deletes the subscriptions the push service says are gone, on 404 and on 410', async () => {
    const keep = await push.addDevice(2, 'keep');
    const gone404 = await push.addDevice(2, 'gone404');
    const gone410 = await push.addDevice(2, 'gone410');
    push.statusByEndpoint.set(gone404, 404);
    push.statusByEndpoint.set(gone410, 410);
    expect(await notifier(2).notify('T', 'M')).toBe(true);
    expect((await devicesOf(2)).map((d) => d.endpoint)).toEqual([keep]);

    push.statusByEndpoint.set(keep, 410);
    expect(await notifier(2).notify('T', 'M')).toBe(false);
    expect(await devicesOf(2)).toEqual([]);
  });

  it('makes one request per device and none when there is nothing to send to', async () => {
    await push.addDevice(2, 'a');
    await push.addDevice(2, 'b');
    await notifier(2).notify('T', 'M');
    expect(push.requests).toHaveLength(2);
    push.requests.length = 0;
    expect(await notifier(3).notify('T', 'M')).toBe(false);
    expect(push.requests).toEqual([]);
  });

  it('hands the notification to the fallback when the user has no device, and reports the count', async () => {
    const logged: string[] = [];
    const fallback = new LogNotifier({ info: () => {}, error: (m) => void logged.push(m) });
    expect(await notifier(2, fallback).notify('T', 'M')).toBe(true);
    expect(logged).toEqual(['[alert] T: M']);
    await push.addDevice(2);
    expect(await notifier(2, fallback).notify('T', 'M')).toBe(true);
    expect(logged).toHaveLength(1);
    expect(await notifier(2).deliver('T', 'M')).toEqual({ devices: 1, delivered: 1 });
  });

  it('delivers nothing without a sender', async () => {
    await push.addDevice(2);
    const silent = new PushNotifier(2, repositories.pushSubscriptions, scope, undefined, {
      info: () => {},
      error: () => {},
    });
    expect(await silent.notify('T', 'M')).toBe(false);
    expect(push.requests).toEqual([]);
  });
});
