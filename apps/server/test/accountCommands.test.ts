import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FetchFn } from '../src/http/FetchFn.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import type { VapidConfig } from '../src/push/VapidConfig.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { runUsersCommand } from '../src/users/runUsersCommand.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { fakeFetch } from './support/fakeFetch.js';
import { PushSubscriber } from './support/PushSubscriber.js';
import { readZip } from './support/readZip.js';

const DAY_MS = 24 * 3_600_000;

let api: TestApi;
let nia: PushSubscriber;
let vapid: VapidConfig;
let posted: { url: string; message: { title: string; body: string } }[];

const recordingFetch: FetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
  posted.push({
    url: String(url),
    message: JSON.parse(nia.decrypt(init?.body as Uint8Array)),
  });
  return new Response(null, { status: 201 });
}) as FetchFn;

beforeEach(async () => {
  posted = [];
  nia = new PushSubscriber();
  vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
  api = await createTestApi(fakeFetch({}).fetch);
  const users = new SqliteUserRepository(api.db);
  await users.create({ name: 'Tess', email: null });
  await users.create({ name: 'Nia', email: null });
  api.db
    .prepare(
      'INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (3, ?, ?, ?, ?)',
    )
    .run('https://push.test/nia', nia.p256dh, nia.auth, '2026-01-01T00:00:00.000Z');
});

describe('metrack users delete', () => {
  it('schedules a deletion with the grace period and tells the user on their devices', async () => {
    const output = await runUsersCommand({
      dataDir: api.dir,
      delete: { userId: 3, cancel: false },
      vapid,
      fetchFn: recordingFetch,
    });
    expect(output).toContain('User 3 will be deleted on');
    const requested = api.db
      .prepare('SELECT deletion_requested_at AS at FROM user WHERE id = 3')
      .get() as { at: string };
    const deleteAt = new Date(Date.parse(requested.at) + 7 * DAY_MS).toISOString();
    expect(output).toContain(deleteAt);
    expect(posted).toHaveLength(1);
    expect(posted[0]!.url).toBe('https://push.test/nia');
    expect(posted[0]!.message.body).toContain(deleteAt.slice(0, 10));
    expect(await runUsersCommand({ dataDir: api.dir })).toContain(`deletion on ${deleteAt}`);
  });

  it('does not tell the user twice and keeps the original date', async () => {
    const command = {
      dataDir: api.dir,
      delete: { userId: 3, cancel: false },
      vapid,
      fetchFn: recordingFetch,
    };
    await runUsersCommand(command);
    const first = api.db.prepare('SELECT deletion_requested_at AS at FROM user WHERE id = 3').get();
    await runUsersCommand(command);
    expect(posted).toHaveLength(1);
    expect(
      api.db.prepare('SELECT deletion_requested_at AS at FROM user WHERE id = 3').get(),
    ).toEqual(first);
  });

  it('cancels the request and says so', async () => {
    await runUsersCommand({
      dataDir: api.dir,
      delete: { userId: 3, cancel: false },
      vapid,
      fetchFn: recordingFetch,
    });
    const output = await runUsersCommand({
      dataDir: api.dir,
      delete: { userId: 3, cancel: true },
      vapid,
      fetchFn: recordingFetch,
    });
    expect(output).toBe('Cancelled the deletion of user 3');
    expect(posted).toHaveLength(2);
    expect(posted[1]!.message.title).toContain('cancelled');
    expect(await runUsersCommand({ dataDir: api.dir, delete: { userId: 3, cancel: true } })).toBe(
      'User 3 has no deletion waiting',
    );
  });

  it('schedules without a message when the user has no device or push is not configured', async () => {
    await runUsersCommand({
      dataDir: api.dir,
      delete: { userId: 2, cancel: false },
      vapid,
      fetchFn: recordingFetch,
    });
    await runUsersCommand({
      dataDir: api.dir,
      delete: { userId: 3, cancel: false },
      fetchFn: recordingFetch,
    });
    expect(posted).toEqual([]);
    expect(
      api.db
        .prepare('SELECT COUNT(*) AS n FROM user WHERE deletion_requested_at IS NOT NULL')
        .get(),
    ).toEqual({ n: 2 });
  });

  it('refuses the owner and unknown users', async () => {
    await expect(
      runUsersCommand({ dataDir: api.dir, delete: { userId: 1, cancel: false } }),
    ).rejects.toThrow('The owner account cannot be deleted');
    await expect(
      runUsersCommand({ dataDir: api.dir, delete: { userId: 99, cancel: false } }),
    ).rejects.toThrow('That user does not exist');
  });

  it('is erased by the server job once the grace period passes', async () => {
    await runUsersCommand({ dataDir: api.dir, delete: { userId: 3, cancel: false } });
    expect(await api.deletion.eraseDue()).toEqual([]);
    api.clock.now = new Date(Date.now() + 8 * DAY_MS);
    expect(await api.deletion.eraseDue()).toEqual([3]);
  });
});

describe('metrack users export', () => {
  it('writes the ZIP of the user to a file', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'metrack-export-')), 'nia.zip');
    const output = await runUsersCommand({ dataDir: api.dir, exportTo: { userId: 3, file } });
    expect(output).toContain(`to ${file}`);
    const data = JSON.parse(readZip(readFileSync(file)).get('data.json')!.toString('utf8'));
    expect(data.user.name).toBe('Nia');
    writeFileSync(file, '');
  });

  it('fails for an unknown user', async () => {
    await expect(
      runUsersCommand({
        dataDir: api.dir,
        exportTo: { userId: 99, file: join(tmpdir(), 'x.zip') },
      }),
    ).rejects.toThrow('There is no user 99');
  });
});
