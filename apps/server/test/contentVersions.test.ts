import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
import { BUMP_CATALOG_VERSION } from '../src/storage/mapping/catalogVersionSql.js';
import { D1ContentVersions } from '../src/storage/d1/D1ContentVersions.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { applyD1Migrations } from './support/d1Migrations.js';

describe('MemoryContentVersions.library', () => {
  it("adds the user's own counter to the base and reads the catalog version", async () => {
    let catalog = 7;
    const versions = new MemoryContentVersions({ current: async () => catalog }, 1000);
    expect(await versions.library(1)).toEqual({ user: 1000, catalog: 7 });
    await versions.bump(1);
    await versions.bump(1);
    await versions.bump(2);
    catalog = 8;
    expect(await versions.library(1)).toEqual({ user: 1002, catalog: 8 });
    expect(await versions.library(2)).toEqual({ user: 1001, catalog: 8 });
    expect(await versions.library(3)).toEqual({ user: 1000, catalog: 8 });
  });

  it('starts from a different base after a restart', async () => {
    const users = new Set<number>();
    for (let i = 0; i < 20; i += 1) {
      users.add((await new MemoryContentVersions({ current: async () => 0 }).library(1)).user);
    }
    expect(users.size).toBeGreaterThan(1);
  });
});

describe('D1ContentVersions.library', () => {
  let miniflare: Miniflare;
  let db: D1Database;

  beforeAll(async () => {
    miniflare = new Miniflare({
      modules: true,
      script: 'export default { fetch() { return new Response(null); } };',
      d1Databases: { DB: 'metrack-content-versions' },
    });
    db = (await miniflare.getD1Database('DB')) as unknown as D1Database;
    await applyD1Migrations(db);
  });

  afterAll(async () => {
    await miniflare.dispose();
  });

  it("reads the user's own counter and the catalog version in one query", async () => {
    const versions = new D1ContentVersions(db);
    expect(await versions.library(1)).toEqual({ user: 0, catalog: 0 });
    for (const id of [1, 2]) {
      await db
        .prepare(`INSERT INTO user (id, name, created_at) VALUES (${id}, 'U${id}', '2026-01-01')`)
        .run();
    }
    await versions.bump(1);
    await versions.bump(1);
    await versions.bump(2);
    expect(await versions.library(1)).toEqual({ user: 2, catalog: 0 });
    await db.prepare(BUMP_CATALOG_VERSION.sql).run();
    await db.prepare(BUMP_CATALOG_VERSION.sql).run();
    expect(await versions.library(1)).toEqual({ user: 2, catalog: 2 });
    expect(await versions.library(2)).toEqual({ user: 1, catalog: 2 });
  });
});
