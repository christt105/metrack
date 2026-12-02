import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

function subscription(
  endpoint: string,
  extra: Partial<{ p256dh: string; userAgent: string }> = {},
) {
  return {
    endpoint,
    p256dh: extra.p256dh ?? 'key',
    auth: 'auth',
    userAgent: extra.userAgent ?? null,
    createdAt: '2026-12-01T10:00:00.000Z',
  };
}

describe.each(backends)('$name push subscriptions', (backend) => {
  let harness: StorageHarness;
  let alice: Repositories;
  let bob: Repositories;
  let bobId: number;

  beforeEach(async () => {
    harness = await backend.open();
    alice = harness.repositories(OWNER_SCOPE);
    bobId = (await alice.users.create({ name: 'Bob', email: null })).id;
    bob = harness.repositories(new FixedUserScope(bobId));
  });

  it('stores and lists the devices of the user in scope, oldest first', async () => {
    await alice.pushSubscriptions.save(subscription('https://push.test/a', { userAgent: 'UA' }));
    await alice.pushSubscriptions.save(subscription('https://push.test/b'));
    await bob.pushSubscriptions.save(subscription('https://push.test/c'));
    const mine = await alice.pushSubscriptions.list();
    expect(mine.map((s) => s.endpoint)).toEqual(['https://push.test/a', 'https://push.test/b']);
    expect(mine[0]).toEqual({
      id: expect.any(Number),
      endpoint: 'https://push.test/a',
      p256dh: 'key',
      auth: 'auth',
      userAgent: 'UA',
      createdAt: '2026-12-01T10:00:00.000Z',
      lastSuccessAt: null,
    });
    expect((await bob.pushSubscriptions.list()).map((s) => s.endpoint)).toEqual([
      'https://push.test/c',
    ]);
  });

  it('updates a known endpoint in place, keeping its date and last success, and moves it to the new user', async () => {
    await alice.pushSubscriptions.save(subscription('https://push.test/a'));
    const [first] = await alice.pushSubscriptions.list();
    await alice.pushSubscriptions.markSuccess(first!.id, '2026-12-02T08:00:00.000Z');
    await alice.pushSubscriptions.save({
      ...subscription('https://push.test/a', { p256dh: 'new-key' }),
      createdAt: '2026-12-09T00:00:00.000Z',
    });
    const [again] = await alice.pushSubscriptions.list();
    expect(again).toMatchObject({
      id: first!.id,
      p256dh: 'new-key',
      createdAt: '2026-12-01T10:00:00.000Z',
      lastSuccessAt: '2026-12-02T08:00:00.000Z',
    });

    await bob.pushSubscriptions.save(subscription('https://push.test/a'));
    expect(await alice.pushSubscriptions.list()).toEqual([]);
    expect((await bob.pushSubscriptions.list()).map((s) => s.id)).toEqual([first!.id]);
    expect(await harness.query('SELECT COUNT(*) AS n FROM push_subscription')).toEqual([{ n: 1 }]);
  });

  it('removes only the devices of the user in scope', async () => {
    await alice.pushSubscriptions.save(subscription('https://push.test/a'));
    await bob.pushSubscriptions.save(subscription('https://push.test/c'));
    const [mine] = await alice.pushSubscriptions.list();
    const [theirs] = await bob.pushSubscriptions.list();

    expect(await bob.pushSubscriptions.delete(mine!.id)).toBe(false);
    expect(await bob.pushSubscriptions.deleteByEndpoint('https://push.test/a')).toBe(false);
    await bob.pushSubscriptions.markSuccess(mine!.id, '2026-12-02T00:00:00.000Z');
    expect((await alice.pushSubscriptions.list())[0]!.lastSuccessAt).toBeNull();

    expect(await alice.pushSubscriptions.deleteByEndpoint('https://push.test/a')).toBe(true);
    expect(await alice.pushSubscriptions.deleteByEndpoint('https://push.test/a')).toBe(false);
    expect(await bob.pushSubscriptions.delete(theirs!.id)).toBe(true);
    expect(await bob.pushSubscriptions.delete(theirs!.id)).toBe(false);
  });

  it('lists the users that have a device, whoever is in scope', async () => {
    expect(await alice.pushSubscriptions.userIds()).toEqual([]);
    await bob.pushSubscriptions.save(subscription('https://push.test/c'));
    await bob.pushSubscriptions.save(subscription('https://push.test/d'));
    expect(await alice.pushSubscriptions.userIds()).toEqual([bobId]);
    await alice.pushSubscriptions.save(subscription('https://push.test/a'));
    expect(await bob.pushSubscriptions.userIds()).toEqual([1, bobId]);
  });

  it('is erased with its user', async () => {
    await bob.pushSubscriptions.save(subscription('https://push.test/c'));
    await alice.accounts.requestDeletion(bobId, '2026-12-01T00:00:00.000Z');
    await alice.accounts.erase(bobId);
    expect(await harness.query('SELECT COUNT(*) AS n FROM push_subscription')).toEqual([{ n: 0 }]);
  });

  it('refuses a subscription without a user in the table', async () => {
    await expect(
      harness.run(
        "INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (999, 'e', 'k', 'a', 't')",
      ),
    ).rejects.toThrow();
  });
});
