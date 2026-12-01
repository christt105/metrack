import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './support/buildTestApp.js';
import { createImageStore } from '../src/images/createImageStore.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { png } from './support/sampleImages.js';
import { signedInAs } from './support/signedInAs.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

async function setup() {
  const db = openTestDatabase();
  const dir = join(mkdtempSync(join(tmpdir(), 'metrack-routes-')), 'images');
  const store = createImageStore(db, dir);
  const app = buildTestApp({
    appVersion: 'test',
    authenticator: signedInAs(),
    scope: OWNER_SCOPE,
    migrationRunner: new MigrationRunner(db, migrations),
    imageStore: store,
  });
  return { app, store, db, dir };
}

describe('image routes', () => {
  it('serves a stored image with its content type', async () => {
    const { app, store } = await setup();
    const image = await store.add(png(2, 3), null);
    const response = await app.inject({ method: 'GET', url: image.ref });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('image/png');
    expect(response.rawPayload.equals(png(2, 3))).toBe(true);
  });

  it('serves the variant of a width when it exists and the original otherwise', async () => {
    const { app, store } = await setup();
    const image = await store.add(png(2, 3), null);
    const absent = await app.inject({ method: 'GET', url: `${image.ref}?w=342` });
    expect(absent.statusCode).toBe(200);
    expect(absent.headers['content-type']).toBe('image/png');
    expect(absent.rawPayload.equals(png(2, 3))).toBe(true);
    expect(absent.headers['cache-control']).toBe('private, max-age=3600');
    const variant = Buffer.from('webp variant');
    await store.writeVariant(image, 342, variant);
    const present = await app.inject({ method: 'GET', url: `${image.ref}?w=342` });
    expect(present.headers['content-type']).toBe('image/webp');
    expect(present.rawPayload.equals(variant)).toBe(true);
    expect(present.headers['cache-control']).toBe('private, max-age=31536000, immutable');
    const other = await app.inject({ method: 'GET', url: `${image.ref}?w=780` });
    expect(other.rawPayload.equals(png(2, 3))).toBe(true);
    expect((await app.inject({ method: 'GET', url: image.ref })).rawPayload.equals(png(2, 3))).toBe(
      true,
    );
  });

  it('refuses a width that is not one of the stored ones', async () => {
    const { app, store } = await setup();
    const image = await store.add(png(2, 3), null);
    for (const w of ['100', 'abc', '', '342.0', '-342']) {
      const response = await app.inject({ method: 'GET', url: `${image.ref}?w=${w}` });
      expect(response.statusCode, w).toBe(400);
      expect(response.json()).toMatchObject({ code: 'invalid_width' });
    }
  });

  it('deletes the variants with the image', async () => {
    const { app, store, dir } = await setup();
    const image = await store.add(png(2, 3), null);
    await store.writeVariant(image, 342, Buffer.from('a'));
    await store.writeVariant(image, 1280, Buffer.from('b'));
    expect((await app.inject({ method: 'DELETE', url: image.ref })).statusCode).toBe(204);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('answers 404 for unknown or malformed hashes', async () => {
    const { app } = await setup();
    expect(
      (await app.inject({ method: 'GET', url: `/api/images/${'a'.repeat(64)}` })).statusCode,
    ).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/images/..%2Fsecret' })).statusCode).toBe(
      404,
    );
    expect((await app.inject({ method: 'DELETE', url: '/api/images/nope' })).statusCode).toBe(404);
  });

  it('deletes one image and cleans orphans', async () => {
    const { app, store, db } = await setup();
    const a = await store.add(png(1, 1, 1), null);
    const b = await store.add(png(1, 1, 2), null);
    db.prepare("UPDATE image SET created_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await app.inject({ method: 'DELETE', url: a.ref })).statusCode).toBe(204);
    expect(await store.get(a.hash)).toBeUndefined();
    const cleanup = await app.inject({ method: 'POST', url: '/api/images/cleanup' });
    expect(cleanup.json()).toEqual({ removed: [b.hash] });
  });
});
