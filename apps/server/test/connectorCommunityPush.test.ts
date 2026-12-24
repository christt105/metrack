import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CommunityNewsClaimer } from '../src/community/CommunityNewsClaimer.js';
import { CommunityPushDesk } from '../src/community/CommunityPushDesk.js';
import type { CommunityPushHandover } from '../src/community/CommunityPushHandover.js';
import type { CommunityPushRequest } from '../src/community/CommunityPushRequest.js';
import { CloudClient } from '../src/connector/CloudClient.js';
import { CommunityPushLoop } from '../src/connector/CommunityPushLoop.js';
import type { ConnectorMaintenance } from '../src/sync/ConnectorMaintenance.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { connectorHarness } from './support/connectorHarness.js';

const URL_PATH = '/api/connector/maintenance/community-push';
const NOON = '2026-12-21T12:00:00.000Z';

async function setup() {
  const maintenance: ConnectorMaintenance = {};
  const harness = await connectorHarness({ maintenance });
  const { repositories, scope, push, db } = harness;
  let clock = new Date(NOON);
  const now = () => clock;
  maintenance.communityPush = new CommunityPushDesk(
    new CommunityNewsClaimer(repositories.communityPush),
    repositories.pushSubscriptions,
    scope,
    push.vapid.publicKey,
    now,
  );
  const publish = async (id: number, handle: string) =>
    repositories.profiles.save(id, {
      ...(await repositories.profiles.get(id)),
      handle,
      enabled: true,
    });
  await publish(1, 'owner');
  await publish(2, 'friend');
  db.exec(`INSERT INTO movie (id, title) VALUES (1, 'Dune');
    INSERT INTO movie_entry (user_id, movie_id, status) VALUES (1, 1, 'completed'), (2, 1, 'completed');`);
  const comment = (owner = 1, author = 3, body = 'Great') =>
    db
      .prepare(
        `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at) VALUES (?, 'movie', 1, ?, ?, ?)`,
      )
      .run(owner, author, body, new Date(clock.getTime() - 60_000).toISOString());
  const { secret } = await harness.createToken(1, 'connector');
  const requests: CommunityPushRequest[] = [];
  const cloud = new CloudClient('http://cloud.test', secret, (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const payload = JSON.parse(String(init?.body)) as CommunityPushRequest;
    requests.push(payload);
    const response = await harness.call('POST', new URL(String(input)).pathname, secret, payload);
    return new Response(response.body, { status: response.statusCode });
  }) as typeof fetch);
  const logs: string[] = [];
  const logger = {
    info: (message: string) => void logs.push(message),
    error: (message: string) => void logs.push(message),
  };
  const loop = new CommunityPushLoop(cloud, push.sender(), logger, now, 0);
  const devices = (userId: number) =>
    scope.run(userId, () => repositories.pushSubscriptions.list());
  const ask = async (body: Partial<CommunityPushRequest> = {}) => {
    const response = await harness.call('POST', URL_PATH, secret, {
      claim: true,
      vapidPublicKey: push.vapid.publicKey,
      ...body,
    });
    return { status: response.statusCode, body: response.json<CommunityPushHandover>() };
  };
  return {
    ...harness,
    comment,
    requests,
    cloud,
    logs,
    logger,
    loop,
    now,
    devices,
    ask,
    setClock: (time: string) => void (clock = new Date(time)),
  };
}

describe('community notifications through the connector', () => {
  it('sends to every device of each user, once, and records what the push services said', async () => {
    const t = await setup();
    const phone = await t.push.addDevice(1, 'phone');
    const old = await t.push.addDevice(1, 'old');
    const broken = await t.push.addDevice(1, 'broken');
    const friend = await t.push.addDevice(2, 'phone');
    t.push.statusByEndpoint.set(old, 410);
    t.push.statusByEndpoint.set(broken, 500);
    t.comment(1);
    t.comment(2);
    await t.repositories.settings.save(2, { ...NO_SETTINGS, language: 'en' });
    await t.loop.tick();
    expect(t.push.delivered).toMatchObject([
      {
        endpoint: phone,
        message: {
          title: 'Nojelly comentó tu reseña de Dune',
          body: '«Great»',
          url: '/people/owner/movies/1',
          tag: 'community-comments',
        },
      },
      {
        endpoint: friend,
        message: { title: 'Nojelly commented on your review of Dune', body: '“Great”' },
      },
    ]);
    expect(t.requests).toHaveLength(3);
    expect(
      (await t.devices(1)).map(({ endpoint, lastSuccessAt }) => [endpoint, lastSuccessAt]),
    ).toEqual([
      [phone, NOON],
      [broken, null],
    ]);
    expect((await t.devices(2)).map(({ lastSuccessAt }) => lastSuccessAt)).toEqual([NOON]);

    await t.loop.tick();
    expect(t.push.delivered).toHaveLength(2);
    expect(t.requests).toHaveLength(4);
  });

  it('hands over the summary and the devices, and nothing the notification does not need', async () => {
    const t = await setup();
    const endpoint = await t.push.addDevice(1, 'phone');
    const [device] = await t.devices(1);
    t.comment();
    t.comment(1, 3, 'More');
    expect((await t.ask()).body).toEqual({
      notification: {
        userId: 1,
        news: {
          kind: 'feedback',
          language: 'es',
          comments: 2,
          reactions: 0,
          threads: 0,
          entry: {
            title: 'Dune',
            season: null,
            cover: null,
            handle: 'owner',
            collection: 'movie',
            itemId: 1,
          },
          only: null,
        },
        devices: [{ id: device!.id, endpoint, p256dh: device!.p256dh, auth: device!.auth }],
      },
      more: true,
    });
    expect((await t.ask()).body).toEqual({ notification: null, more: false });
    expect(t.push.requests).toEqual([]);
  });

  it('takes outcomes only for the devices of the user they are about', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    await t.push.addDevice(2, 'phone');
    const [mine] = await t.devices(1);
    const [theirs] = await t.devices(2);
    const report = (outcome: 'accepted' | 'gone') =>
      t.ask({
        claim: false,
        outcomes: { userId: 2, devices: [{ id: mine!.id, outcome }] },
      });
    expect((await report('gone')).status).toBe(200);
    expect((await report('accepted')).status).toBe(200);
    expect(await t.devices(1)).toEqual([mine]);
    expect(await t.devices(2)).toEqual([theirs]);
    await t.ask({
      claim: false,
      outcomes: { userId: 2, devices: [{ id: theirs!.id, outcome: 'gone' }] },
    });
    expect(await t.devices(2)).toEqual([]);
  });

  it('claims nothing without being asked to, nor at night, but takes the outcomes', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    const [device] = await t.devices(1);
    const outcomes = { userId: 1, devices: [{ id: device!.id, outcome: 'accepted' as const }] };
    t.comment();
    expect((await t.ask({ claim: false, outcomes })).body).toEqual({
      notification: null,
      more: false,
    });
    expect((await t.devices(1))[0]?.lastSuccessAt).toBe(NOON);
    for (const night of ['2026-12-21T22:00:00.000Z', '2026-12-22T07:59:59.999Z']) {
      t.setClock(night);
      expect((await t.ask({ outcomes })).body).toEqual({ notification: null, more: false });
      expect((await t.devices(1))[0]?.lastSuccessAt).toBe(night);
    }
    t.setClock('2026-12-22T08:00:00.000Z');
    expect((await t.ask()).body.notification).not.toBeNull();
  });

  it('claims nothing for a connector with other keys', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    t.comment();
    expect(await t.ask({ vapidPublicKey: 'other' })).toMatchObject({
      status: 409,
      body: { code: 'vapid_key_mismatch' },
    });
    expect((await t.ask()).body.notification).not.toBeNull();
  });

  it('refuses a body with other outcomes', async () => {
    const t = await setup();
    const devices = [{ id: 1, outcome: 'failed' }] as unknown as [];
    expect((await t.ask({ outcomes: { userId: 1, devices } })).status).toBe(400);
  });

  it('neither logs nor stores the subscriptions', async () => {
    const t = await setup();
    const written = [vi.spyOn(fs, 'writeFileSync'), vi.spyOn(fs, 'appendFileSync')];
    const writes = vi.spyOn(process.stdout, 'write');
    try {
      const secrets: string[] = [];
      for (const [name, status] of [
        ['ok', 201],
        ['refused', 403],
        ['gone', 410],
      ] as const) {
        t.push.statusByEndpoint.set(await t.push.addDevice(1, name), status);
      }
      t.db.exec(
        `INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (1, 'not-an-address', 'broken-key', 'broken-auth', 'x')`,
      );
      for (const device of await t.devices(1)) {
        secrets.push(device.endpoint, device.p256dh, device.auth);
      }
      const sender = t.push.sender();
      Reflect.set(sender, 'logger', t.logger);
      t.comment();
      await new CommunityPushLoop(t.cloud, sender, t.logger, t.now, 0).tick();
      expect(t.push.delivered).toHaveLength(1);
      expect(t.logs).toHaveLength(2);
      const said = [...t.logs, ...writes.mock.calls.map(([chunk]) => String(chunk))].join('\n');
      for (const secret of secrets) expect(said).not.toContain(secret);
      for (const spy of written) expect(spy).not.toHaveBeenCalled();
      expect(JSON.stringify(t.requests)).not.toContain('push.test');
    } finally {
      writes.mockRestore();
      for (const spy of written) spy.mockRestore();
    }
  });

  it('refuses a browser session and the tokens that are not a connector token', async () => {
    const t = await setup();
    await t.push.addDevice(1, 'phone');
    t.comment();
    const payload = { claim: true, vapidPublicKey: t.push.vapid.publicKey };
    const session = await t.app.inject({
      method: 'POST',
      url: URL_PATH,
      headers: { cookie: await t.cookieFor(1) },
      payload,
    });
    expect(session.statusCode).toBe(403);
    for (const scope of ['write', 'read'] as const) {
      const { secret } = await t.createToken(1, scope);
      expect((await t.call('POST', URL_PATH, secret, payload)).statusCode, scope).toBe(403);
    }
    expect(
      (await t.app.inject({ method: 'POST', url: URL_PATH, payload })).statusCode,
    ).toBeGreaterThanOrEqual(401);
    expect((await t.ask()).body.notification).not.toBeNull();
  });

  it('answers 501 when the server has no VAPID keys', async () => {
    const { createToken, call } = await connectorHarness({ maintenance: {} });
    const { secret } = await createToken(1, 'connector');
    const response = await call('POST', URL_PATH, secret, { claim: true, vapidPublicKey: 'k' });
    expect(response.statusCode).toBe(501);
  });
});
