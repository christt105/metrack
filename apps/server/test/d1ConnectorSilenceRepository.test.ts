import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { D1ConnectorSilenceRepository } from '../src/storage/d1/D1ConnectorSilenceRepository.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { applyD1Migrations } from './support/d1Migrations.js';

let miniflare: Miniflare;
let db: D1Database;

beforeAll(async () => {
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-silence' },
  });
  const DB = await miniflare.getD1Database('DB');
  await applyD1Migrations(DB);
  await DB.prepare(
    "INSERT INTO user (id, name, email, created_at, role, handle) VALUES (1, 'Owner', 'o@example.test', '2026-01-01T00:00:00.000Z', 'owner', 'owner')",
  ).run();
  db = DB as unknown as D1Database;
});

afterAll(async () => {
  await miniflare.dispose();
});

const insertToken = (name: string, scope: string, createdAt: string, lastUsedAt: string | null) =>
  db
    .prepare(
      'INSERT INTO api_token (user_id, name, secret_hash, scope, created_at, last_used_at) VALUES (1, ?, ?, ?, ?, ?)',
    )
    .bind(name, name, scope, createdAt, lastUsedAt)
    .run();

describe('D1ConnectorSilenceRepository', () => {
  it('has no heartbeat without a connector token, whatever other tokens did', async () => {
    const repository = new D1ConnectorSilenceRepository(db);
    await insertToken('read', 'read', '2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z');
    expect(await repository.state(1)).toEqual({ lastSeenAt: null, alertedAt: null });
  });

  it('uses the newest use among connector tokens, or the creation of a token never used', async () => {
    const repository = new D1ConnectorSilenceRepository(db);
    await insertToken('fresh', 'connector', '2026-04-01T00:00:00.000Z', null);
    expect((await repository.state(1)).lastSeenAt).toBe('2026-04-01T00:00:00.000Z');
    await insertToken('used', 'connector', '2026-01-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
    expect((await repository.state(1)).lastSeenAt).toBe('2026-05-01T00:00:00.000Z');
  });

  it('stores and clears the warning', async () => {
    const repository = new D1ConnectorSilenceRepository(db);
    await repository.markAlerted(1, '2026-06-01T00:00:00.000Z');
    await repository.markAlerted(1, '2026-06-02T00:00:00.000Z');
    expect((await repository.state(1)).alertedAt).toBe('2026-06-02T00:00:00.000Z');
    await repository.clearAlerted(1);
    expect((await repository.state(1)).alertedAt).toBeNull();
  });
});
